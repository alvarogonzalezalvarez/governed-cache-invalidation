import { missedThresholds, type Report, type Versions } from "./report.ts";

export type Permission =
  | {
      readonly allowed: true;
      readonly reused?: { readonly cases: number; readonly reason: string };
    }
  | { readonly allowed: false; readonly why: string };

interface Asked {
  readonly versions: Versions;
  /** The version of each case, by its id. */
  readonly cases: Readonly<Record<string, string>>;
  readonly reason?: string | undefined;
}

const no = (why: string): Permission => ({ allowed: false, why });

/** Whether the held-out cases can run after their last report (D16 of plan-with-live-model). */
export function mayRunHeldOut(last: Report | undefined, asked: Asked): Permission {
  if (!last) return { allowed: true };
  const before = new Set(Object.values(last.cases));
  const now = Object.values(asked.cases);
  const repeated = now.filter((version) => before.has(version)).length;
  const isSame =
    last.versions.model === asked.versions.model &&
    last.versions.effort === asked.versions.effort &&
    last.versions.instructions === asked.versions.instructions &&
    last.versions.tools === asked.versions.tools &&
    last.versions.timeLimit === asked.versions.timeLimit;

  if (isSame) {
    if (repeated !== before.size || repeated !== now.length) {
      return no(
        "The cases changed, but the model, effort, instructions, tools and time limit did not.",
      );
    }
    return last.runs.some(({ result }) => result === "unreachable")
      ? {
          allowed: true,
          reused: { cases: repeated, reason: "Some run could not reach the model." },
        }
      : no("Nothing changed since the last report, and all its runs could reach the model.");
  }
  if (repeated === 0) return { allowed: true };
  if (missedThresholds(last).length > 0) {
    return no(
      `The last report did not reach the thresholds, so new held-out cases are needed: ${repeated} are the same.`,
    );
  }
  const reason = asked.reason?.trim();
  return reason
    ? { allowed: true, reused: { cases: repeated, reason } }
    : no(
        `${repeated} cases are the same as in the last report. Give the reason of the change with --reason. If the results of that report were used to decide it, new held-out cases are needed instead.`,
      );
}
