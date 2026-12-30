import { describe, expect, it } from "vitest";
import * as z from "zod";
import { MODEL } from "../../src/protocol/live.ts";
import { ProviderFailure, type FailureCategory } from "../../src/worker/provider-failure.ts";
import type { Turn } from "../../src/worker/provider.ts";
import { createAnthropic } from "../../src/worker/providers/anthropic.ts";

// Shapes of the documentation of the Messages API. Nothing here calls the network.

const thinking = { type: "thinking", thinking: "", signature: "c2lnbmF0dXJl" };
const toolUse = (id: string, name: string, input: object) => ({
  type: "tool_use",
  id,
  name,
  input,
});

const message = (stop_reason: string, content: readonly object[], more: object = {}) => ({
  id: "msg_01",
  type: "message",
  role: "assistant",
  model: MODEL,
  content,
  stop_reason,
  stop_sequence: null,
  usage: {
    input_tokens: 2100,
    output_tokens: 180,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
  },
  ...more,
});

/** An adapter over a server that answers this, and what it was sent. */
function setup(body: unknown, init?: ResponseInit) {
  const sent: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
  const adapter = createAnthropic("test-key", (url, request) => {
    if (typeof url !== "string" || typeof request?.body !== "string") throw new Error("not JSON");
    const parsed: unknown = JSON.parse(request.body);
    if (typeof parsed !== "object" || !parsed) throw new Error("not an object");
    sent.push({ url, headers: new Headers(request.headers), body: { ...parsed } });
    return Promise.resolve(Response.json(body, init));
  });
  return { adapter, sent };
}

const { signal } = new AbortController();
const TURNS: readonly Turn[] = [{ kind: "request", text: "The price of 101 has changed" }];
const tokens = { input: 2100, output: 180 };

describe("answers of the provider", () => {
  it("reads one tool call", async () => {
    const content = [thinking, toolUse("toolu_1", "inspect_tag", { tag: "product:101" })];
    const { adapter } = setup(message("tool_use", content));
    expect(await adapter.call(TURNS, signal)).toEqual({
      kind: "tools",
      tokens,
      calls: [{ id: "toolu_1", name: "inspect_tag", arguments: { tag: "product:101" } }],
      raw: content,
    });
  });

  it("reads several tool calls of the same answer, in order", async () => {
    const content = [
      thinking,
      { type: "text", text: "Let me look." },
      toolUse("toolu_1", "read_inspection", {}),
      toolUse("toolu_2", "inspect_tag", { tag: "product:108" }),
    ];
    const { adapter } = setup(message("tool_use", content));
    expect(await adapter.call(TURNS, signal)).toMatchObject({
      calls: [{ id: "toolu_1" }, { id: "toolu_2", arguments: { tag: "product:108" } }],
      raw: content,
    });
  });

  it("reads a refusal", async () => {
    const refusal = { stop_details: { type: "refusal", category: null, explanation: null } };
    const { adapter } = setup(message("refusal", [], refusal));
    expect(await adapter.call(TURNS, signal)).toEqual({ kind: "declined", tokens });
  });

  it.each(["max_tokens", "schema_enforcement_failed", "end_turn", "a_new_reason"])(
    "uses nothing of an answer that stopped with %s, even with a tool call in it",
    async (reason) => {
      const content = [toolUse("toolu_1", "plan_invalidation", { tags: ["layout:global"] })];
      const { adapter } = setup(message(reason, content));
      expect(await adapter.call(TURNS, signal)).toEqual({ kind: "unusable", tokens });
    },
  );

  it.each<[number, FailureCategory]>([
    [400, "rejected request"],
    [401, "authentication"],
    [429, "rate limit"],
    [500, "server error"],
    [529, "overload"],
  ])("keeps only the category of an error %s", async (status, category) => {
    const error = { type: "error", error: { type: "api_error", message: "The price of 101" } };
    const { adapter } = setup(error, { status });
    await expect(adapter.call(TURNS, signal)).rejects.toEqual(new ProviderFailure(category));
    await expect(adapter.count(TURNS, signal)).rejects.toEqual(new ProviderFailure(category));
  });

  it("fails without a key, and sends nothing", async () => {
    let sent = 0;
    const adapter = createAnthropic(undefined, () => {
      sent += 1;
      return Promise.resolve(new Response());
    });
    await expect(adapter.call(TURNS, signal)).rejects.toThrow("authentication");
    expect(sent).toBe(0);
  });
});

describe("requests to the provider", () => {
  it("counts the same input that it sends", async () => {
    const { adapter, sent } = setup({ ...message("end_turn", []), input_tokens: 2050 });
    expect(await adapter.count(TURNS, signal)).toBe(2050);
    await adapter.call(TURNS, signal);
    const [counted, called] = sent;
    expect(counted?.url).toBe("https://api.anthropic.com/v1/messages/count_tokens");
    expect(called?.url).toBe("https://api.anthropic.com/v1/messages");
    expect(called?.body).toEqual({ ...counted?.body, max_tokens: 2000 });
    expect(called?.headers.get("x-api-key")).toBe("test-key");
    expect(called?.headers.get("anthropic-version")).toBe("2026-10-21");
  });

  it("asks with adaptive thinking at medium effort, and without a cache", async () => {
    const { adapter, sent } = setup(message("end_turn", []));
    await adapter.call(TURNS, signal);
    expect(sent[0]?.body).toMatchObject({
      model: MODEL,
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      tool_choice: { type: "auto" },
    });
    expect(JSON.stringify(sent[0]?.body)).not.toContain("cache_control");
    const tools = z.array(z.object({ strict: z.boolean() })).parse(sent[0]?.body["tools"]);
    expect(tools.map(({ strict }) => strict)).toEqual(Array.from({ length: 5 }, () => true));
  });

  it("gives an answer back whole, and all its results in one message", async () => {
    const raw = [thinking, toolUse("a", "read_inspection", {}), toolUse("b", "purge", {})];
    const { adapter, sent } = setup(message("end_turn", []));
    const results = [
      { id: "a", content: "{}", isError: false },
      { id: "b", content: "no such tool", isError: true },
    ];
    await adapter.call([...TURNS, { kind: "answer", raw }, { kind: "results", results }], signal);
    expect(sent[0]?.body["messages"]).toEqual([
      { role: "user", content: "The price of 101 has changed" },
      { role: "assistant", content: raw },
      {
        role: "user",
        content: [
          { type: "tool_result", tool_use_id: "a", content: "{}", is_error: false },
          { type: "tool_result", tool_use_id: "b", content: "no such tool", is_error: true },
        ],
      },
    ]);
  });
});
