import type { StaleObjects } from "../../src/domain/verification.ts";
import type { Review } from "../../src/domain/review.ts";
import type { Run } from "../../src/ui/session.ts";

export interface Metrics {
  /** Share of the planned purges, counted per layer, that the content change needed. */
  readonly precision: number;
  /** Cached copies that the plan would purge although their content did not change. */
  readonly unnecessary: number;
  /** Stale copies left in all layers, before any refill. */
  readonly stale: number;
  /** Stale copies in all layers after the refill, when one ran. */
  readonly staleAfterRefill?: number;
}

function verified(run: Run, after: "purge" | "refill"): StaleObjects | undefined {
  const outcomes = run.trace.filter((step) => step.kind === "verification");
  return outcomes.findLast((step) => step.after === after)?.stale;
}

/** What was stale before any refill: as verified after the purge, or as it is if nothing ran. */
export const residual = (run: Run, now: StaleObjects): StaleObjects =>
  verified(run, "purge") ?? now;

/** The plan of a run that has one. */
export function planOf(run: Run): Review {
  if (run.outcome.kind !== "plan") throw new Error(`The run has no plan: ${run.outcome.kind}`);
  return run.outcome.review;
}

/** What an eval without a plan reports, instead of the metrics of a plan. */
export function answerOf(run: Run): { readonly outcome: string } {
  if (run.outcome.kind === "plan") throw new Error("The run has a plan: measure it.");
  return { outcome: run.outcome.kind === "no-purge" ? "no purge needed" : "question" };
}

const count = (stale: StaleObjects): number => Object.values(stale).flat().length;

export function measure(run: Run, stale: StaleObjects): Metrics {
  const request = run.trace.find((step) => step.kind === "request");
  const changed = new Set(request?.changed);
  const planned = planOf(run).impact.flatMap((layer) => layer.keys);
  const unnecessary = planned.filter((key) => !changed.has(key)).length;
  const refilled = verified(run, "refill");
  return {
    precision: planned.length === 0 ? 0 : (planned.length - unnecessary) / planned.length,
    unnecessary,
    stale: count(stale),
    ...(refilled && { staleAfterRefill: count(refilled) }),
  };
}
