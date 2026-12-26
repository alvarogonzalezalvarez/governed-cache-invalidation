import type { StaleObjects } from "../../src/domain/verification.ts";
import type { Run } from "../../src/ui/session.ts";

export interface Metrics {
  /** Share of the planned purges, counted per layer, that the content change needed. */
  readonly precision: number;
  /** Cached copies that the plan would purge although their content did not change. */
  readonly unnecessary: number;
  /** Stale copies left in all layers. */
  readonly stale: number;
}

export function measure(run: Run, stale: StaleObjects): Metrics {
  const request = run.trace.find((step) => step.kind === "request");
  const changed = new Set(request?.changed);
  const planned = run.review.impact.flatMap((layer) => layer.keys);
  const unnecessary = planned.filter((key) => !changed.has(key)).length;
  return {
    precision: planned.length === 0 ? 0 : (planned.length - unnecessary) / planned.length,
    unnecessary,
    stale: Object.values(stale).flat().length,
  };
}
