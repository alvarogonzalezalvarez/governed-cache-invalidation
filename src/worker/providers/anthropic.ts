import * as z from "zod";
import { MODEL } from "../../protocol/live.ts";
import { INSTRUCTIONS } from "../instructions.ts";
import { MAX_OUTPUT_TOKENS } from "../limits.ts";
import { ProviderFailure, type FailureCategory } from "../provider-failure.ts";
import type { Answer, Provider, Turn } from "../provider.ts";
import { ENDING, MCP_TOOLS } from "../tools.ts";

const API = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";
/** How much the model thinks. A new value needs a new report on the held-out cases (D16). */
export const EFFORT = "medium";
/** These can change an answer too, so `evals/ready.json` has them (D8). */
export const THINKING = { type: "adaptive" } as const;
/** Not forced: a forced call leaves no room to think before it. */
export const TOOL_CHOICE = { type: "auto" } as const;
export const STRICT_TOOLS = true;

/** The API can add fields, so unknown ones are let through and only these are read. */
const message = z.object({
  stop_reason: z.string(),
  content: z.array(z.looseObject({ type: z.string() })),
  usage: z.object({
    input_tokens: z.number().int().nonnegative(),
    output_tokens: z.number().int().nonnegative(),
  }),
});
const toolUse = z.object({
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()),
});
const counted = z.object({ input_tokens: z.number().int().nonnegative() });

/** The documented statuses. Any other one is told by its class. */
const CATEGORIES: ReadonlyMap<number, FailureCategory> = new Map([
  [401, "authentication"],
  [402, "billing"],
  [403, "authentication"],
  [429, "rate limit"],
  [529, "overload"],
]);
const categoryOf = (status: number): FailureCategory =>
  CATEGORIES.get(status) ?? (status >= 500 ? "server error" : "rejected request");

/** The body in the expected shape. Its errors are dropped, because they can quote it. */
function readAs<T>(schema: z.ZodType<T>, body: unknown): T {
  const { data, success } = schema.safeParse(body);
  if (!success) throw new ProviderFailure("unreadable answer");
  return data;
}

/** The same in every call: a change would make the thinking of the earlier ones invalid. */
const FIXED = {
  model: MODEL,
  system: INSTRUCTIONS,
  tools: [...MCP_TOOLS, ENDING].map(({ name, description, inputSchema }) => ({
    name,
    description,
    strict: STRICT_TOOLS,
    input_schema: { ...inputSchema, additionalProperties: false },
  })),
  tool_choice: TOOL_CHOICE,
  thinking: THINKING,
  output_config: { effort: EFFORT },
};

function toMessage(turn: Turn) {
  switch (turn.kind) {
    case "request":
      return { role: "user", content: turn.text };
    case "answer":
      return { role: "assistant", content: turn.raw };
    case "results":
      return {
        role: "user",
        content: turn.results.map(({ id, content, isError }) => ({
          type: "tool_result",
          tool_use_id: id,
          content,
          is_error: isError,
        })),
      };
    default:
      return turn satisfies never;
  }
}

function toAnswer(body: unknown): Answer {
  const { stop_reason, content, usage } = readAs(message, body);
  const tokens = { input: usage.input_tokens, output: usage.output_tokens };
  switch (stop_reason) {
    case "tool_use": {
      const calls = z.array(toolUse).safeParse(content.filter(({ type }) => type === "tool_use"));
      if (!calls.success) return { kind: "unusable", tokens };
      return {
        kind: "tools",
        tokens,
        calls: calls.data.map(({ id, name, input }) => ({ id, name, arguments: input })),
        // Whole and in order: the thinking blocks have to go back unchanged.
        raw: content,
      };
    }
    case "refusal":
      return { kind: "declined", tokens };
    // At these two a call can be cut short, so none of the answer is used.
    case "max_tokens":
    case "schema_enforcement_failed":
      return { kind: "unusable", tokens };
    // Such as `end_turn`: the model wrote text instead of using a tool.
    default:
      return { kind: "unusable", tokens };
  }
}

/** Claude through the Messages API, with `fetch` and without retries. */
export function createAnthropic(
  key: string | undefined,
  send: typeof fetch = (input, init) => fetch(input, init),
): Provider {
  async function post(url: string, body: object, signal: AbortSignal): Promise<unknown> {
    if (!key) throw new ProviderFailure("authentication");
    const { status, ok, text } = await exchange(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": API_VERSION,
      },
      body: JSON.stringify(body),
      signal,
    });
    // The body of an error can repeat what was sent, so only its status is kept.
    if (!ok) throw new ProviderFailure(categoryOf(status));
    try {
      return JSON.parse(text);
    } catch {
      throw new ProviderFailure("unreadable answer");
    }
  }

  /** The connection can fail before the answer or in the middle of it. */
  async function exchange(url: string, init: RequestInit) {
    try {
      const response = await send(url, init);
      return { status: response.status, ok: response.ok, text: await response.text() };
    } catch {
      throw new ProviderFailure("network");
    }
  }

  return {
    async count(turns, signal) {
      const body = { ...FIXED, messages: turns.map(toMessage) };
      return readAs(counted, await post(`${API}/count_tokens`, body, signal)).input_tokens;
    },
    async call(turns, signal) {
      const body = {
        ...FIXED,
        max_tokens: MAX_OUTPUT_TOKENS,
        messages: turns.map(toMessage),
      };
      return toAnswer(await post(API, body, signal));
    },
  };
}
