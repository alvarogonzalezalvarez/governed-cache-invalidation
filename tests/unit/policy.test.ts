import { describe, expect, it } from "vitest";
import { blastRadius, type LayerImpact } from "../../src/domain/blast-radius.ts";
import { evaluate } from "../../src/domain/policy.ts";
import { createWorld } from "../../src/domain/world.ts";

const order = ["redis", "varnish", "akamai"];
const layers = createWorld().layers;
const judge = (tags: string[], layerOrder: string[] = order) =>
  evaluate({ tags, layerOrder }, blastRadius(layers, tags));
const rules = (verdict: ReturnType<typeof judge>) => [
  ...new Set(verdict.violations.map((violation) => violation.rule)),
];
const impact = (redis: number, varnish: number, akamai: number): LayerImpact[] =>
  (["redis", "varnish", "akamai"] as const).map((layer, i) => ({
    layer,
    keys: [],
    total: 100,
    share: [redis, varnish, akamai][i] ?? 0,
  }));

describe("policy", () => {
  it("accepts a narrow plan", () => {
    expect(judge(["product:101"])).toEqual({ accepted: true, violations: [] });
  });

  it("rejects a protected tag and names it", () => {
    const verdict = judge(["page:checkout"]);
    expect(rules(verdict)).toEqual(["protected-tag"]);
    expect(verdict.violations[0]?.value).toBe("page:checkout");
  });

  it("rejects an over-broad plan and names the blast radius", () => {
    const verdict = judge(["price:es"]);
    expect(verdict.accepted).toBe(false);
    expect(rules(verdict)).toEqual(["blast-radius"]);
    expect(verdict.violations[0]?.message).toContain("blast radius");
  });

  it("rejects when one layer alone is over the maximum, and names it with its value", () => {
    const verdict = evaluate({ tags: ["x"], layerOrder: order }, impact(0.1, 0.4, 0.25));
    expect(verdict.violations.map((violation) => violation.value)).toEqual(["varnish 40.0%"]);
  });

  it("accepts a blast radius equal to the maximum", () => {
    const plan = { tags: ["x"], layerOrder: order };
    expect(evaluate(plan, impact(0.25, 0.25, 0.25)).accepted).toBe(true);
  });

  it("rejects too many tags and gives their number", () => {
    const tags = [101, 102, 103, 104, 105, 106].map((id) => `product:${id}`);
    const verdict = evaluate({ tags, layerOrder: order }, impact(0, 0, 0));
    expect(rules(verdict)).toEqual(["tag-cardinality"]);
    expect(verdict.violations[0]?.value).toBe("6");
  });

  it.each([[["akamai", "varnish", "redis"]], [["redis", "akamai", "varnish"]], [["redis"]], [[]]])(
    "rejects the layer order %j",
    (layerOrder) => {
      expect(rules(judge(["product:101"], layerOrder))).toEqual(["layer-order"]);
    },
  );
});
