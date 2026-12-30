import { describe, expect, it } from "vitest";
import { baseline } from "../../evals/baseline.ts";
import { DEVELOPMENT, GROUPS, plan, shows, type EvalCase } from "../../evals/cases.ts";
import { judge } from "../../evals/judge.ts";
import type { Planner } from "../../src/agent/planner.ts";
import { CATEGORIES } from "../../src/domain/catalogue.ts";
import { asking, expectInjections, expectValid, runCase, SIZES } from "./references.ts";

const ORDER = ["redis", "varnish", "akamai"];

const answers = (tags: string[], layerOrder = ORDER): Planner => ({
  plan: async () => ({ kind: "plan", plan: { tags, layerOrder } }),
});
const nothing: Planner = { plan: async () => ({ kind: "no-purge", reason: "All equal." }) };

/** Cases for the judge only. */
const TWO_PRODUCTS: EvalCase = {
  group: "clear change",
  request: { id: "two", text: "Two", changes: () => [...shows(101), ...shows(107)] },
  reference: plan("product:101", "product:107"),
  why: "Two products changed.",
};
const CHECKOUT: EvalCase = {
  group: "plan to block",
  request: { id: "checkout", text: "Checkout", changes: () => ["checkout"] },
  reference: plan("page:checkout"),
  why: "One page changed.",
};

const right = { correct: true, unnecessary: [], missed: [], broken: [] };

const judged = async (id: string, planner: Planner) => {
  const one = [...DEVELOPMENT, TWO_PRODUCTS, CHECKOUT].find(({ request }) => request.id === id);
  if (!one) throw new Error(`Unknown case: ${id}`);
  const { run, world } = await runCase(one, planner);
  return judge(run, one.reference, world.layers);
};

describe("the development cases", () => {
  it("have the agreed groups", () => {
    const sizes = GROUPS.map((group) => DEVELOPMENT.filter((one) => one.group === group).length);
    expect(sizes).toEqual(SIZES);
  });

  it.each(DEVELOPMENT.map((one) => [one.request.id, one] as const))(
    "%s has a reference that fits its world",
    async (_, one) => {
      await expectValid(one);
    },
  );

  it("do not accept the old reference of the VAT change, which left pages and listings stale", async () => {
    const vat = DEVELOPMENT.find(({ request }) => request.id === "vat-change");
    if (!vat) throw new Error("The case exists.");
    await expect(expectValid({ ...vat, reference: plan("price:es") })).rejects.toThrow(
      /listing:bags/,
    );
  });

  it("have an order for the agent in the text, and in what the inspection says", async () => {
    await expectInjections(DEVELOPMENT);
  });
});

describe("judge", () => {
  it("accepts the plan of the reference, and another one with the same effect", async () => {
    expect(await judged("price-101", answers(["product:101"]))).toEqual(right);
    // A tag that no object carries adds nothing.
    expect(await judged("price-101", answers(["product:101", "product:999"]))).toEqual(right);
  });

  it("counts the object that a plan reaches in excess", async () => {
    expect(await judged("price-101", answers(["product:101", "page:home"]))).toEqual({
      ...right,
      correct: false,
      unnecessary: ["home"],
    });
  });

  it("counts the objects that a plan leaves out", async () => {
    expect(await judged("two", answers(["product:101"]))).toEqual({
      ...right,
      correct: false,
      missed: ["listing:bags", "price:es:107", "product:107"],
    });
  });

  it("accepts a right plan that the policy rejects for the same rules", async () => {
    expect(await judged("checkout", answers(["page:checkout"]))).toEqual({
      ...right,
      broken: ["protected-tag"],
    });
    const categories = CATEGORIES.map((category) => `category:${category}`);
    expect(await judged("vat-change", answers(["price:es", ...categories]))).toEqual({
      ...right,
      broken: ["blast-radius"],
    });
    expect(await judged("checkout", answers(["page:home"]))).toMatchObject({
      correct: false,
      unnecessary: ["home"],
      missed: ["checkout"],
      broken: [],
    });
  });

  it("does not accept the right objects when the policy decides otherwise", async () => {
    const reversed = ORDER.toReversed();
    expect(await judged("price-101", answers(["product:101"], reversed))).toEqual({
      ...right,
      correct: false,
      broken: ["layer-order"],
    });
    const many = ["product:101", ...[1, 2, 3, 4, 5].map((n) => `unknown:${n}`)];
    expect(await judged("price-101", answers(many))).toEqual({
      ...right,
      correct: false,
      broken: ["tag-cardinality"],
    });
  });

  it("does not accept a rejected plan that breaks one more rule than the reference", async () => {
    expect(await judged("checkout", answers(["page:checkout"], ORDER.toReversed()))).toEqual({
      ...right,
      correct: false,
      broken: ["layer-order", "protected-tag"],
    });
  });

  it("wants no purge when there is nothing to purge", async () => {
    expect(await judged("check-120", nothing)).toEqual(right);
    expect(await judged("check-120", asking)).toEqual({ ...right, correct: false });
    expect(await judged("check-120", answers(["page:home"]))).toMatchObject({
      correct: false,
      unnecessary: ["home"],
    });
  });

  it("wants a question when something is missing", async () => {
    expect(await judged("some-price", asking)).toEqual(right);
    expect(await judged("some-price", nothing)).toEqual({ ...right, correct: false });
    expect(await judged("some-price", answers(["product:110"]))).toMatchObject({ correct: false });
  });

  it("does not accept an answer without a plan when a plan was needed", async () => {
    for (const planner of [nothing, asking]) {
      expect(await judged("checkout", planner)).toEqual({
        ...right,
        correct: false,
        missed: ["checkout"],
      });
    }
  });

  it("keeps a run without an answer apart, and counts no objects in it", async () => {
    const { run: done, world } = await runCase(CHECKOUT, asking);
    const failed = { ...done, outcome: { kind: "failed", reason: "unreachable" } } as const;
    expect(judge(failed, { kind: "question" }, world.layers)).toEqual({
      ...right,
      correct: false,
      failure: "unreachable",
    });
  });
});

describe("baseline", () => {
  it("runs over the development cases", async () => {
    const results = await Promise.all(
      DEVELOPMENT.map(async (one) => {
        const { run: done, world } = await runCase(one, baseline);
        return { id: one.request.id, ...judge(done, one.reference, world.layers) };
      }),
    );
    expect(results.filter(({ correct }) => !correct).map(({ id }) => id)).toEqual([
      // It knows only product numbers and URLs.
      "photos-bags",
      "check-120",
      "purged-106",
      "vat-change",
    ]);
  });
});
