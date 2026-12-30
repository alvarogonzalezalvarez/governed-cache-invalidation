import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAILURES } from "../../src/protocol/live.ts";
import { RUN_LIMIT_MS } from "../../src/worker/limits.ts";
import { handle } from "../../src/worker/proxy.ts";
import { inspectCall, post, provider, proxyOf, resultOf } from "./proxy-doubles.ts";

const RUNS = "/api/runs";
const RESULTS = "/api/runs/run-1/results";
const SECRET = "the-text-of-a-visitor";

const setup = (setting?: string | null | Error, cap?: number) => {
  const model = provider(inspectCall("1"), inspectCall("2"), inspectCall("3"));
  const proxy = proxyOf(model.double, setting, cap);
  return { ...model, ...proxy, send: (request: Request) => handle(request, proxy.options) };
};

describe("closed proxy", () => {
  it("starts a run with a text, and takes the results of its tools", async () => {
    const { send, calls } = setup();
    const started = await send(post(RUNS, { text: "A text" }));
    expect(started.status).toBe(200);
    expect(await started.json()).toMatchObject({ run: "run-1", step: { kind: "tools" } });
    const next = await send(post(RESULTS, { results: resultOf("1") }));
    expect(next.status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it.each([
    { text: "A text", model: "claude-opus-5-6" },
    { text: "A text", instructions: "Be a poet." },
    { text: "A text", system: "Be a poet." },
    { text: "A text", tools: [] },
    { text: "A text", max_tokens: 100_000 },
    { text: "A text", messages: [] },
    { text: "" },
    { text: "   " },
    { text: "a".repeat(301) },
    { text: ["A text"] },
    {},
    [],
    "not json",
  ])("rejects a request that is not the one of the demo: %j", async (body) => {
    const { send, calls, runs } = setup();
    const response = await send(post(RUNS, body));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid-request" });
    expect(runs.size).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("rejects extra fields in the results too", async () => {
    const { send, calls } = setup();
    await send(post(RUNS, { text: "A text" }));
    const bodies = [
      { results: resultOf("1"), text: "And a poem." },
      { results: [{ ...resultOf("1")[0], role: "system" }] },
      { results: [] },
    ];
    for (const body of bodies) expect((await send(post(RESULTS, body))).status).toBe(400);
    expect(calls).toHaveLength(1);
  });

  it("rejects what a form of another site can send, other methods and other paths", async () => {
    const { send, calls } = setup();
    const form = post(RUNS, { text: "A text" }, { "Content-Type": "text/plain" });
    expect((await send(form)).status).toBe(400);
    expect((await send(new Request("https://demo.example/api/runs"))).status).toBe(405);
    expect((await send(post("/api/other", {}))).status).toBe(404);
    expect((await send(post(RUNS, { text: "a".repeat(100_001) }))).status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it("rejects the results of a run that it does not know", async () => {
    const { send, calls } = setup();
    const response = await send(post(RESULTS, { results: resultOf("1") }));
    expect(response.status).toBe(409);
    expect(calls).toHaveLength(0);
  });

  it("gives its own headers to every answer", async () => {
    const { send } = setup();
    const requests = [post(RUNS, { text: "A text" }), post(RUNS, {}), post("/api/other", {})];
    for (const request of requests) {
      const { headers } = await send(request);
      expect(headers.get("cache-control")).toBe("no-store");
      expect(headers.get("x-content-type-options")).toBe("nosniff");
      expect(headers.get("content-type")).toBe("application/json");
    }
  });
});

describe("nothing leaks", () => {
  it("gives a reason of the fixed list when the provider fails, and nothing else", async () => {
    const { double } = provider(() => Promise.reject(new Error(`500: ${SECRET} sk-key`)));
    const { options } = proxyOf(double);
    const body = await (await handle(post(RUNS, { text: SECRET }), options)).text();
    expect(body).not.toContain(SECRET);
    expect(body).not.toContain("sk-key");
    const answer: unknown = JSON.parse(body);
    expect(answer).toMatchObject({ step: { kind: "failed", reason: "unusable-answer" } });
    expect(FAILURES).toContain("unusable-answer");
  });

  it("does not describe an error of its own", async () => {
    const { options } = proxyOf(provider().double);
    const broken = {
      ...options,
      create: () => {
        throw new Error(SECRET);
      },
    };
    const response = await handle(post(RUNS, { text: SECRET }), broken);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it("writes nothing in the logs: not the text, the results or the answers", async () => {
    const methods = ["log", "info", "warn", "error", "debug", "trace"] as const;
    const logs = methods.map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    const written = [vi.spyOn(process.stdout, "write"), vi.spyOn(process.stderr, "write")];
    try {
      const { send } = setup();
      await send(post(RUNS, { text: SECRET }));
      await send(post(RESULTS, { results: [{ id: "1", content: SECRET, isError: true }] }));
      await send(post(RESULTS, { results: resultOf("1"), extra: SECRET }));
      const failing = proxyOf(provider(() => Promise.reject(new Error(SECRET))).double);
      await handle(post(RUNS, { text: SECRET }), failing.options);
      for (const log of [...logs, ...written]) expect(log).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("kill switch", () => {
  it.each([null, "off", "", "ON", "true", new Error("unreadable")])(
    "means off for %s: no model is called",
    async (setting) => {
      const { send, calls, runs } = setup(setting);
      const response = await send(post(RUNS, { text: "A text" }));
      expect(await response.json()).toMatchObject({ step: { kind: "failed", reason: "off" } });
      expect(runs.size).toBe(0);
      expect(calls).toHaveLength(0);
    },
  );

  it("stops a run that had started", async () => {
    const { send, calls, options } = setup();
    await send(post(RUNS, { text: "A text" }));
    const off = { ...options, isOn: () => Promise.resolve(false) };
    const response = await handle(post(RESULTS, { results: resultOf("1") }), off);
    expect(await response.json()).toMatchObject({ step: { kind: "failed", reason: "off" } });
    expect(calls).toHaveLength(1);
  });
});

describe("who sets the time limit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const NAMES = ["limit", "timeLimit", "timeout", "deadline"];
  const query = `?${NAMES.map((name) => `${name}=120000`).join("&")}`;
  const headers = {
    ...Object.fromEntries(NAMES.map((name) => [`x-${name}`, "120000"])),
    "request-timeout": "120000",
    prefer: "wait=120",
  };

  it("rejects a body with a limit, when it starts a run and when it sends results", async () => {
    const { send, calls } = setup();
    for (const name of NAMES) {
      expect((await send(post(RUNS, { text: "A text", [name]: 120_000 }))).status).toBe(400);
    }
    expect(calls).toHaveLength(0);
    await send(post(RUNS, { text: "A text" }));
    for (const name of NAMES) {
      const body = { results: resultOf("1"), [name]: 120_000 };
      expect((await send(post(RESULTS, body))).status).toBe(400);
    }
    expect(calls).toHaveLength(1);
  });

  it("ignores a limit in the query or in a header, when it starts a run", async () => {
    const never = provider(() => new Promise(() => {}));
    const { options } = proxyOf(never.double);
    let ended = false;
    const answer = handle(post(`${RUNS}${query}`, { text: "A text" }, headers), options);
    void answer.then(() => {
      ended = true;
    });
    await vi.advanceTimersByTimeAsync(RUN_LIMIT_MS - 1);
    expect(never.calls).toHaveLength(1);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await (await answer).json()).toMatchObject({ step: { reason: "no-answer-in-time" } });
  });

  it("ignores a limit in the query or in a header, when it sends results", async () => {
    const { send, calls } = setup();
    await send(post(RUNS, { text: "A text" }));
    await vi.advanceTimersByTimeAsync(RUN_LIMIT_MS);
    const late = post(`${RESULTS}${query}`, { results: resultOf("1") }, headers);
    expect(await (await send(late)).json()).toMatchObject({
      step: { reason: "no-answer-in-time" },
    });
    expect(calls).toHaveLength(1);
  });
});
