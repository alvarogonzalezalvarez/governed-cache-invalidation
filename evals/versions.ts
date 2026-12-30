import { createHash } from "node:crypto";
import { createCatalogue } from "../src/domain/catalogue.ts";
import { changedBy } from "../src/domain/requests.ts";
import { MODEL, RUN_LIMIT_MS } from "../src/protocol/live.ts";
import { INSTRUCTIONS } from "../src/worker/instructions.ts";
import { EFFORT } from "../src/worker/providers/anthropic.ts";
import { ENDING, MCP_TOOLS } from "../src/worker/tools.ts";
import type { EvalCase } from "./cases.ts";
import type { Versions } from "./report.ts";

const hash = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);

/** All that decides how the live model plans. A report holds only for these. */
export const currentVersions = (): Versions => ({
  model: MODEL,
  effort: EFFORT,
  instructions: hash(INSTRUCTIONS),
  tools: hash([...MCP_TOOLS, ENDING]),
  timeLimit: RUN_LIMIT_MS,
});

/** One hash of them all, for `evals/ready.json` (D8 of plan-with-live-model). */
export const hashOf = ({ model, effort, instructions, tools, timeLimit }: Versions): string =>
  hash([model, effort, instructions, tools, timeLimit]);

/** Identifies what a case asks and expects. Its reason in words does not count. */
export function versionOf({ request, reference, group }: EvalCase): string {
  const { text, url, edit, past } = request;
  const changed = changedBy(request, createCatalogue());
  return hash([group, text, url ?? null, edit ?? null, past?.events ?? [], changed, reference]);
}
