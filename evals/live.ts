import { join } from "node:path";
import { parseArgs } from "node:util";
import { createAnthropic } from "../src/worker/providers/anthropic.ts";
import { evaluate, loadCases, Refused } from "./command.ts";
import { SETS } from "./report.ts";

/** `pnpm evals:live <set>`. It calls the real model and costs money: only the author runs it. */

const USAGE = 'Usage: pnpm evals:live development | held-out [--reason "why something changed"]';

try {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { reason: { type: "string" } },
  });
  const set = SETS.find((name) => name === positionals[0]);
  if (!set || positionals.length !== 1) throw new Refused(USAGE);
  const key = process.env["ANTHROPIC_API_KEY"];
  if (!key) throw new Refused("ANTHROPIC_API_KEY is not set.");
  const path = await evaluate({
    set,
    cases: await loadCases(set),
    provider: createAnthropic(key),
    reports: join(import.meta.dirname, "reports"),
    print: console.info,
    reason: values.reason,
  });
  console.info(`Report: ${path}`);
} catch (error) {
  const isExpected = error instanceof Refused;
  console.error(isExpected ? `${error.message} Nothing was run.` : error);
  process.exitCode = 1;
}
