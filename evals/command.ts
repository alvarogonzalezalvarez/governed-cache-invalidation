import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ProviderFailure } from "../src/worker/provider-failure.ts";
import type { Provider } from "../src/worker/provider.ts";
import { DEVELOPMENT, type EvalCase } from "./cases.ts";
import { mayRunHeldOut } from "./held-out-rules.ts";
import { report, toMarkdown, type Report, type SETS, type Versions } from "./report.ts";
import { REPETITIONS, runBaseline, runCases, type RunCasesOptions } from "./run-cases.ts";
import { currentVersions, versionOf } from "./versions.ts";

export type CaseSet = (typeof SETS)[number];

/** The held-out cases are not even loaded with the development ones. */
export const loadCases = async (set: CaseSet): Promise<readonly EvalCase[]> =>
  set === "development" ? DEVELOPMENT : (await import("./held-out.ts")).HELD_OUT;

/** The command does not run, and nothing has been spent. */
export class Refused extends Error {}

export interface EvalOptions extends Pick<
  RunCasesOptions,
  "cases" | "provider" | "stop" | "clock"
> {
  readonly set: CaseSet;
  /** Where the folder of each set is. */
  readonly reports: string;
  readonly print: (line: string) => void;
  /** Why something changed since the last held-out report, when its cases are used again. */
  readonly reason?: string | undefined;
  readonly versions?: Versions;
}

/** The newest report of a folder and its name, without the extension. */
export async function lastReport(
  folder: string,
): Promise<{ name: string; report: Report } | undefined> {
  const names = (await readdir(folder)).filter((name) => name.endsWith(".json")).toSorted();
  const last = names.at(-1);
  if (!last) return undefined;
  const data: unknown = JSON.parse(await readFile(join(folder, last), "utf8"));
  return { name: last.replace(/\.json$/, ""), report: report.parse(data) };
}

/** The version of each case, by its id. */
export const versionsOf = (cases: readonly EvalCase[]): Record<string, string> =>
  Object.fromEntries(cases.map((one) => [one.request.id, versionOf(one)]));

/** A free request, so that a wrong key or an outage does not become a report of 60 failures. */
async function expectReachable(provider: Provider): Promise<void> {
  try {
    await provider.count([{ kind: "request", text: "Hello" }], AbortSignal.timeout(30_000));
  } catch (error) {
    const category = error instanceof ProviderFailure ? error.category : "unknown";
    throw new Refused(`The provider cannot be reached: ${category}.`);
  }
}

/** Runs a set of cases and adds its report. Answers the path of the page to read. */
export async function evaluate(options: EvalOptions): Promise<string> {
  const { set, cases, provider, reports, print, reason, versions = currentVersions() } = options;
  const folder = join(reports, set);
  await mkdir(folder, { recursive: true });
  const ids = versionsOf(cases);
  const permission =
    set === "held-out"
      ? mayRunHeldOut((await lastReport(folder))?.report, { versions, cases: ids, reason })
      : { allowed: true as const };
  if (!permission.allowed) throw new Refused(permission.why);
  await expectReachable(provider);

  const total = cases.length * REPETITIONS;
  const { runs, complete } = await runCases({
    ...options,
    // Without the results: a held-out run is not to be stopped in view of them.
    progress: (done, cost) => print(`${done} of ${total}, $${(cost / 1_000_000).toFixed(4)}`),
  });
  const date = new Date().toISOString();
  const made: Report = {
    set,
    date,
    complete,
    versions,
    cases: ids,
    ...(permission.reused && { reused: permission.reused }),
    runs,
    baseline: await runBaseline(cases),
  };
  const path = join(folder, date.replaceAll(":", ""));
  // These flags never replace a report.
  await writeFile(`${path}.json`, `${JSON.stringify(made, null, 2)}\n`, { flag: "wx" });
  await writeFile(`${path}.md`, toMarkdown(made), { flag: "wx" });
  return `${path}.md`;
}
