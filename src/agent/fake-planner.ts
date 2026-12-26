import type { Planner, ProposedPlan } from "./planner.ts";

const ORIGIN_FIRST = ["redis", "varnish", "akamai"];

/** What the fake "decides" for each request of the demo, including the bad ideas. */
const SCRIPTS: Readonly<Record<string, readonly string[]>> = {
  "price-101": ["product:101"],
  "rename-103": ["product:103"],
  "vat-change": ["price:es"],
  "legal-footer": ["layout:global"],
  "checkout-copy": ["page:checkout"],
};

export function createFakePlanner(
  scripts: Readonly<Record<string, readonly string[]>> = SCRIPTS,
  layerOrder: readonly string[] = ORIGIN_FIRST,
): Planner {
  return {
    async plan(request, client): Promise<ProposedPlan> {
      const tags = scripts[request.id];
      if (!tags) throw new Error(`The fake model has no answer for: ${request.id}`);

      for (const tag of tags) {
        await client.callTool({ name: "inspect_tag", arguments: { tag } });
      }
      await client.callTool({ name: "estimate_blast_radius", arguments: { tags } });
      const result = await client.callTool({
        name: "plan_invalidation",
        arguments: { tags, layerOrder },
      });
      if (result.isError) throw new Error("plan_invalidation failed");
      return parsePlan(result.structuredContent);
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
