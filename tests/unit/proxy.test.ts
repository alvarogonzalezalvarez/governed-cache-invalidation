import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FAILURES,
  MAX_ERROR_LENGTH,
  MAX_RESULT_LENGTH,
  RUN_LIMIT_MS,
} from "../../src/protocol/live.ts";
import { MAX_BODY_BYTES } from "../../src/worker/limits.ts";
import { createAnthropic } from "../../src/worker/providers/anthropic.ts";
import { handle } from "../../src/worker/proxy.ts";
import { INSPECTED, inspectCall, post, provider, proxyOf, resultOf } from "./proxy-doubles.ts";

const RUNS = "/api/runs";
const RESULTS = "/api/runs/run-1/results";
const SECRET = "the-text-of-a-visitor";

const setup = (setting?: string | null | Error, cap?: number) => {
  const model = provider(inspectCall("1"), inspectCall("2"), inspectCall("3"));
  const proxy = proxyOf(model.double, setting, cap);
  return { ...model, ...proxy, send: (request: Request) => handle(request, proxy.options) };
};

/** A request to start a run whose body arrives in pieces. */
function streamed(body: ReadableStream<Uint8Array>): Request {
  const init: RequestInit & { duplex: "half" } = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    duplex: "half",
  };
  return new Request(`https://demo.example${RUNS}`, init);
}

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

  it.each([
    ["result", MAX_RESULT_LENGTH, false],
    ["error", MAX_ERROR_LENGTH, true],
  ])("takes the longest %s of a tool, and nothing longer", async (_, longest, isError) => {
    const { send, calls } = setup();
    await send(post(RUNS, { text: "A text" }));
    const of = (length: number) => {
      const content = isError ? "a".repeat(length) : INSPECTED.padEnd(length);
      return post(RESULTS, { results: [{ id: "1", content, isError }] });
    };
    expect((await send(of(longest + 1))).status).toBe(400);
    expect(calls).toHaveLength(1);
    expect((await send(of(longest))).status).toBe(200);
    expect(calls).toHaveLength(2);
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

  it("stops reading a body as soon as it passes the limit", async () => {
    const { send, calls } = setup();
    const chunk = new Uint8Array(MAX_BODY_BYTES / 4).fill(97);
    let read = 0;
    const cancel = vi.fn<() => void>();
    const endless = new ReadableStream<Uint8Array>(
      {
        pull: (controller) => {
          read += 1;
          controller.enqueue(chunk);
        },
        cancel,
      },
      { highWaterMark: 0 },
    );
    expect((await send(streamed(endless))).status).toBe(413);
    expect(read).toBe(5);
    expect(cancel).toHaveBeenCalledOnce();
    expect(calls).toHaveLength(0);
  });

  it("reads a body whose characters are split between two pieces", async () => {
    const { send, calls } = setup();
    const bytes = new TextEncoder().encode(JSON.stringify({ text: "Precio en €" }));
    const cut = bytes.indexOf(0xe2) + 1;
    const pieces = new ReadableStream<Uint8Array>({
      start: (controller) => {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut));
        controller.close();
      },
    });
    expect((await send(streamed(pieces))).status).toBe(200);
    expect(calls[0]?.turns).toEqual([{ kind: "request", text: "Precio en €" }]);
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

const silence = () => vi.spyOn(console, "error").mockImplementation(() => {});
const counts = () => Promise.resolve(Response.json({ input_tokens: 10 }));

describe("nothing leaks", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("gives a reason of the fixed list when the provider fails, and nothing else", async () => {
    silence();
    const { double } = provider(() => Promise.reject(new Error(`500: ${SECRET} sk-key`)));
    const { options } = proxyOf(double);
    const body = await (await handle(post(RUNS, { text: SECRET }), options)).text();
    expect(body).not.toContain(SECRET);
    expect(body).not.toContain("sk-key");
    const answer: unknown = JSON.parse(body);
    expect(answer).toMatchObject({ step: { kind: "failed", reason: "unreachable" } });
    expect(FAILURES).toContain("unreachable");
  });

  it("does not describe an error of its own, and logs only that it is its own", async () => {
    const log = silence();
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
    expect(log.mock.calls).toEqual([["The live model could not be reached: proxy"]]);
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
      for (const log of [...logs, ...written]) expect(log).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("category of a provider error", () => {
  const KEY = "sk-secret-key";
  const says = `${SECRET} ${KEY}`;
  const status = (code: number) => () =>
    Promise.resolve(Response.json({ type: "error", error: { message: says } }, { status: code }));

  it.each<[category: string, send: () => Promise<Response>]>([
    ["authentication", status(401)],
    ["authentication", status(403)],
    ["billing", status(402)],
    ["rate limit", status(429)],
    ["overload", status(529)],
    ["rejected request", status(400)],
    ["rejected request", status(413)],
    ["server error", status(500)],
    ["server error", status(504)],
    ["network", () => Promise.reject(new TypeError(says))],
    ["unreadable answer", () => Promise.resolve(new Response(`<html>${says}`))],
    ["unreadable answer", () => Promise.resolve(Response.json({ input_tokens: says }))],
  ])("logs only %s, and the page gets the same reason", async (category, send) => {
    const methods = ["log", "info", "warn", "debug", "trace"] as const;
    const others = methods.map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    const log = silence();
    try {
      // The error comes while the tokens are counted, and then in the call itself.
      for (const failsAt of [1, 2]) {
        let sent = 0;
        const adapter = createAnthropic(KEY, () => {
          sent += 1;
          return sent === failsAt ? send() : counts();
        });
        const { options } = proxyOf(adapter);
        const body = await (await handle(post(RUNS, { text: SECRET }), options)).text();
        expect(JSON.parse(body)).toMatchObject({ step: { kind: "failed", reason: "unreachable" } });
        expect(body).not.toMatch(new RegExp(`${SECRET}|${KEY}|${category}`));
        expect(sent).toBe(failsAt);
      }
      const line = [`The live model could not be reached: ${category}`];
      expect(log.mock.calls).toEqual([line, line]);
      for (const other of others) expect(other).not.toHaveBeenCalled();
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
