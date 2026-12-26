import type { Client } from "@modelcontextprotocol/client";

export interface PlanningRequest {
  readonly id: string;
  readonly text: string;
}

export interface ProposedPlan {
  readonly tags: readonly string[];
  readonly layerOrder: readonly string[];
}

/** The seam between the demo and a model. It receives an MCP client and nothing else. */
export interface Planner {
  plan(request: PlanningRequest, client: Client): Promise<ProposedPlan>;
}
