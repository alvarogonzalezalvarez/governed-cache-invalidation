import * as z from "zod";
import type { Planner, PlannerAnswer } from "../src/agent/planner.ts";
import { LAYER_ORDER } from "../src/domain/layers.ts";

const inspection = z.object({
  report: z
    .object({
      url: z.string(),
      copies: z.array(z.object({ compared: z.object({ comparison: z.string() }).optional() })),
    })
    .optional(),
});

const PRODUCT = /\b1(?:0[1-9]|1\d|2[0-4])\b/g;

/** The tag of the object at a URL without a product number. */
const tagAt = (url: string): string =>
  url === "/es"
    ? "page:home"
    : url.replace("/es/checkout", "page:checkout").replace("/es/category/", "category:");

const purge = (tags: readonly string[]): PlannerAnswer => ({
  kind: "plan",
  plan: { tags, layerOrder: LAYER_ORDER },
});

/** What a few rules without a model get right. The live model is worth its cost only above this. */
export const baseline: Planner = {
  async plan({ text }, client) {
    const products = text.match(PRODUCT);
    if (products) return purge(products.map((product) => `product:${product}`));
    const result = await client.callTool({ name: "read_inspection", arguments: {} });
    const { report } = inspection.parse(result.structuredContent);
    const isUnequal = report?.copies.some(
      ({ compared }) => compared && compared.comparison !== "equal",
    );
    if (report && isUnequal) return purge([tagAt(report.url)]);
    return { kind: "question", question: "What has changed?" };
  },
};
