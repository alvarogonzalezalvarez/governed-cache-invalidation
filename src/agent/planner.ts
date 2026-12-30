import type { Client } from "@modelcontextprotocol/client";
import type { Failure, Usage } from "../protocol/live.ts";

export interface PlanningRequest {
  readonly id: string;
  readonly text: string;
}

export interface ProposedPlan {
  readonly tags: readonly string[];
  readonly layerOrder: readonly string[];
}

/** An answer that purges nothing. */
export type NoPlan =
  | { readonly kind: "no-purge"; readonly reason: string }
  | { readonly kind: "question"; readonly question: string };

export type PlannerAnswer = { readonly kind: "plan"; readonly plan: ProposedPlan } | NoPlan;

/** What a planner that waits for a model needs to know and to tell. */
export interface PlanningContext {
  /** Aborted when nobody waits for the answer any more. */
  readonly signal: AbortSignal;
  /**
   * Called with all that the run has used, each time that it changes. The last call may not exist
   * when nobody could say whether it was made.
   */
  readonly report: (usage: Usage, lastMayNotExist?: boolean) => void;
}

/** A model gave no valid outcome, for a reason that the visitor can be told. */
export class PlanningFailure extends Error {
  readonly reason: Failure;

  constructor(reason: Failure) {
    super(reason);
    this.reason = reason;
  }
}

/** The seam between the demo and a model. To act, it receives an MCP client and nothing else. */
export interface Planner {
  plan(request: PlanningRequest, client: Client, context?: PlanningContext): Promise<PlannerAnswer>;
}

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** The plan in a result of `plan_invalidation`. */
export function parsePlan(value: unknown): ProposedPlan {
  if (typeof value === "object" && value && "tags" in value && "layerOrder" in value) {
    const { tags, layerOrder } = value;
    if (strings(tags) && strings(layerOrder)) return { tags, layerOrder };
  }
  throw new Error("plan_invalidation returned no plan");
}
