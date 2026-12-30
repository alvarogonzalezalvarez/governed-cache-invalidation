/** The limits of ADR 0002. They are values of the proxy: no request changes them. */

import { MAX_CALL_COST } from "../protocol/live.ts";

export const MAX_INPUT_TOKENS = 8000;
export const MAX_OUTPUT_TOKENS = 2000;

/** The count of the provider is an estimate, so the real input stays under its maximum. */
export const MAX_COUNTED_TOKENS = 7800;

/** The most that all the calls of a UTC day may cost, in millionths of a US dollar. */
export const DAILY_CAP = 500_000;

/** How long the proxy keeps a run, whatever happens to it. */
export const RETENTION_MS = 10 * 60_000;

/** The largest body of a request, in bytes. A run cannot use more: its input has a limit in tokens. */
export const MAX_BODY_BYTES = 100_000;

/** The most characters of a final question or reason. The longest of the reports has 366. */
export const MAX_ENDING_LENGTH = 600;

/** The most characters of the arguments of a tool call, as JSON. The longest of the reports has 399. */
export const MAX_ARGUMENTS_LENGTH = 800;

/** The list price of the model: 0.10 and 0.50 US dollars per million input and output tokens. */
export const costOf = (input: number, output: number): number =>
  Math.ceil((input + 5 * output) / 10);

if (costOf(MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS) !== MAX_CALL_COST) {
  throw new Error("The maximum cost of a call does not match the limits.");
}
