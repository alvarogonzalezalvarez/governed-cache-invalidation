import type { ToolCall, ToolResult } from "../protocol/live.ts";

/** A conversation in the words of the demo. Each adapter translates it for its provider. */
export type Turn =
  | { readonly kind: "request"; readonly text: string }
  /** What the model answered, as the provider wants it back: unchanged. */
  | { readonly kind: "answer"; readonly raw: unknown }
  | { readonly kind: "results"; readonly results: readonly ToolResult[] };

export interface Tokens {
  readonly input: number;
  readonly output: number;
}

export type Answer = {
  /** Missing when the provider did not report it. */
  readonly tokens?: Tokens;
} & (
  | { readonly kind: "tools"; readonly calls: readonly ToolCall[]; readonly raw: unknown }
  | { readonly kind: "declined" }
  /** Plain text, an answer cut by the output limit, or a call that does not match its schema. */
  | { readonly kind: "unusable" }
);

/**
 * A model behind an adapter. Both methods reject with a `ProviderFailure` when there is no answer of
 * the model, and never retry.
 */
export interface Provider {
  /** The input tokens of the next call. It costs nothing. */
  count(turns: readonly Turn[], signal: AbortSignal): Promise<number>;
  call(turns: readonly Turn[], signal: AbortSignal): Promise<Answer>;
}
