import type { Client } from "@modelcontextprotocol/client";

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

/** The seam between the demo and a model. It receives an MCP client and nothing else. */
export interface Planner {
  plan(request: PlanningRequest, client: Client): Promise<PlannerAnswer>;
}
