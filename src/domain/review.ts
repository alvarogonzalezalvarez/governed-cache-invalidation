import { blastRadius, type LayerImpact } from "./blast-radius.ts";
import { fingerprint, type Layers } from "./layers.ts";
import { DEFAULT_POLICY, evaluate, type Plan, type PolicyConfig, type Verdict } from "./policy.ts";

/** A plan as a human sees it before deciding. */
export interface Review {
  readonly plan: Plan;
  readonly impact: readonly LayerImpact[];
  readonly verdict: Verdict;
  /** What the layers held when the plan was made. */
  readonly fingerprint: string;
}

/** Computes impact and verdict from the layers themselves: nothing the planner says is trusted. */
export function review(layers: Layers, plan: Plan, config: PolicyConfig = DEFAULT_POLICY): Review {
  const exact: Plan = Object.freeze({
    tags: Object.freeze([...new Set(plan.tags)]),
    layerOrder: Object.freeze([...plan.layerOrder]),
  });
  const impact = blastRadius(layers, exact.tags);
  return {
    plan: exact,
    impact,
    verdict: evaluate(exact, impact, config),
    fingerprint: fingerprint(layers),
  };
}
