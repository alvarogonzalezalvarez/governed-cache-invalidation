import * as z from "zod";

/** What the page and its proxy say to each other. Nothing here is specific to a provider. */

export const MODEL = "claude-haiku-5-5";
export const MAX_TEXT = 300;
export const MAX_CALLS = 4;

/**
 * How long a run may take without an outcome, all its calls included. The proxy enforces it. The
 * page has the same value only to know when to stop waiting.
 */
export const RUN_LIMIT_MS = 30_000;

/** Money is counted in whole millionths of a US dollar, never in decimals. */
export const MAX_CALL_COST = 1800;

/**
 * Why a live run has no valid outcome. The page never gets another reason. It is unreachable when
 * there is no answer of the model, and unusable only when the model did give one.
 */
export const FAILURES = [
  "off",
  "daily-cap",
  "no-answer-in-time",
  "unreachable",
  "declined",
  "too-many-steps",
  "input-too-large",
  "unusable-answer",
] as const;
export type Failure = (typeof FAILURES)[number];

/** The text as it is sent, or nothing when it is out of range. */
export function validText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed.length > 0 && text.length <= MAX_TEXT ? trimmed : undefined;
}

const count = z.number().int().nonnegative();

const usage = z.object({
  calls: count,
  input: count,
  output: count,
  /** In millionths of a US dollar. A call whose use is unknown counts at its maximum. */
  cost: count,
  /** Calls whose use the provider did not report. Their tokens are not in the sums. */
  unknown: count,
});
/** What a run has used so far. */
export type Usage = Readonly<z.infer<typeof usage>>;

export const NO_USAGE: Usage = { calls: 0, input: 0, output: 0, cost: 0, unknown: 0 };

/** The same use with one more call, about which nothing is known yet. */
export const withUnknownCall = (used: Usage): Usage => ({
  ...used,
  calls: used.calls + 1,
  cost: used.cost + MAX_CALL_COST,
  unknown: used.unknown + 1,
});

const toolCall = z.object({
  id: z.string(),
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()),
});
export type ToolCall = Readonly<z.infer<typeof toolCall>>;

export const step = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("tools"), calls: z.array(toolCall).min(1) }),
  z.object({ kind: z.literal("no-purge"), reason: z.string().trim().min(1) }),
  z.object({ kind: z.literal("question"), question: z.string().trim().min(1) }),
  z.object({ kind: z.literal("failed"), reason: z.enum(FAILURES) }),
]);
export type Step = z.infer<typeof step>;

/** What the proxy answers to a request that it accepts. */
export const reply = z.object({ run: z.string(), step, usage });
export type Reply = z.infer<typeof reply>;

/** Strict: a request that names a model, instructions, tools or a limit is not a valid one. */
export const startRequest = z.strictObject({
  text: z.string().refine((text) => validText(text) !== undefined),
});

/** The most characters of a tool result, and of an error. The longest real ones have 2,535 and 341. */
export const MAX_RESULT_LENGTH = 4000;
export const MAX_ERROR_LENGTH = 1000;

const toolResult = z
  .strictObject({ id: z.string(), content: z.string(), isError: z.boolean() })
  .refine(
    ({ content, isError }) => content.length <= (isError ? MAX_ERROR_LENGTH : MAX_RESULT_LENGTH),
  );
export type ToolResult = Readonly<z.infer<typeof toolResult>>;

export const resultsRequest = z.strictObject({ results: z.array(toolResult).min(1) });
