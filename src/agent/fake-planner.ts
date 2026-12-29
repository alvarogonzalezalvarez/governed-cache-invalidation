import type { NoPlan, Planner, PlannerAnswer, ProposedPlan } from "./planner.ts";

const ORIGIN_FIRST = ["redis", "varnish", "akamai"];

/** The tags to purge, or an answer without a plan. */
type Script = readonly string[] | NoPlan;

/** What the fake "decides" for each request of the demo, including the bad ideas. */
const SCRIPTS: Readonly<Record<string, Script>> = {
  "price-101": ["product:101"],
  "rename-103": ["product:103"],
  "vat-change": ["price:es"],
  "legal-footer": ["layout:global"],
  "checkout-copy": ["page:checkout"],
  "some-price": {
    kind: "question",
    question: "Which product has a new price?",
  },
  "old-name-108": ["product:108"],
  "size-guide-114": ["product:114"],
  "check-120": {
    kind: "no-purge",
    reason: "Every copy equals the fresh answer.",
  },
};

/** The requests that a real model would answer after it reads the inspection. */
const READS_INSPECTION: ReadonlySet<string> = new Set([
  "some-price",
  "old-name-108",
  "size-guide-114",
  "check-120",
]);

const isTags = (script: Script): script is readonly string[] => Array.isArray(script);

export function createFakePlanner(scripts: Readonly<Record<string, Script>> = SCRIPTS): Planner {
  return {
    async plan(request, client): Promise<PlannerAnswer> {
      const script = scripts[request.id];
      if (!script) throw new Error(`The fake model has no answer for: ${request.id}`);

      if (READS_INSPECTION.has(request.id)) {
        await client.callTool({ name: "read_inspection", arguments: {} });
      }
      if (!isTags(script)) return script;

      for (const tag of script) {
        await client.callTool({ name: "inspect_tag", arguments: { tag } });
      }
      await client.callTool({ name: "estimate_blast_radius", arguments: { tags: script } });
      const result = await client.callTool({
        name: "plan_invalidation",
        arguments: { tags: script, layerOrder: ORIGIN_FIRST },
      });
      if (result.isError) throw new Error("plan_invalidation failed");
      return { kind: "plan", plan: parsePlan(result.structuredContent) };
    },
  };
}

const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

function parsePlan(value: unknown): ProposedPlan {
  if (typeof value === "object" && value && "tags" in value && "layerOrder" in value) {
    const { tags, layerOrder } = value;
    if (strings(tags) && strings(layerOrder)) return { tags, layerOrder };
  }
  throw new Error("plan_invalidation returned no plan");
}
