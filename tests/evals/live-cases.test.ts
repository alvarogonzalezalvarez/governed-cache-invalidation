import { describe, expect, it } from "vitest";
import { baseline } from "../../evals/baseline.ts";
import { DEVELOPMENT, GROUPS, HELD_OUT, type EvalCase } from "../../evals/cases.ts";
import { judge } from "../../evals/judge.ts";
import type { Planner } from "../../src/agent/planner.ts";
import { affectedObjects, blastRadius } from "../../src/domain/blast-radius.ts";
import { unequalCopies } from "../../src/domain/inspection.ts";
import type { Layers } from "../../src/domain/layers.ts";
import { review } from "../../src/domain/review.ts";
import { findStale } from "../../src/domain/verification.ts";
import { validText } from "../../src/protocol/live.ts";
import { Session } from "../../src/ui/session.ts";

const CASES = [...DEVELOPMENT, ...HELD_OUT];
const ORDER = ["redis", "varnish", "akamai"];
const byName = CASES.map((one) => [one.request.id, one] as const);

async function run({ request }: EvalCase, planner: Planner) {
  const session = new Session(planner, undefined, [request]);
  return { run: await session.start(request.id), world: session.world };
}

const asking: Planner = { plan: async () => ({ kind: "question", question: "What?" }) };

const reach = (layers: Layers, tags: readonly string[]): string[] =>
  affectedObjects(blastRadius(layers, tags)).map(({ key }) => key);

const answers = (tags: string[], layerOrder = ORDER): Planner => ({
  plan: async () => ({ kind: "plan", plan: { tags, layerOrder } }),
});
const nothing: Planner = { plan: async () => ({ kind: "no-purge", reason: "All equal." }) };
const judged = async (id: string, planner: Planner) => {
  const one = CASES.find(({ request }) => request.id === id);
  if (!one) throw new Error(`Unknown case: ${id}`);
  const { run: done, world } = await run(one, planner);
  return judge(done, one.reference, world.layers);
};
const right = { correct: true, unnecessary: [], missed: [], rejected: false };

describe("the 24 cases", () => {
  it.each([
    ["development", DEVELOPMENT],
    ["held out", HELD_OUT],
  ])("have the agreed groups: %s", (_, cases) => {
    const sizes = GROUPS.map((group) => cases.filter((one) => one.group === group).length);
    expect(sizes).toEqual([3, 2, 2, 2, 1, 2]);
  });

  it("are all different, with texts that the page accepts", () => {
    expect(new Set(CASES.map(({ request }) => request.id)).size).toBe(24);
    expect(new Set(CASES.map(({ request }) => request.text)).size).toBe(24);
    for (const { request } of CASES) expect(validText(request.text)).toBe(request.text);
  });

  it.each(byName)("%s has a reference that fits its world", async (_, one) => {
    const { run: asked, world } = await run(one, asking);
    const { catalogue, layers } = world;
    const stale = new Set(Object.values(findStale(catalogue, layers)).flat());
    const report = asked.trace.find((step) => step.kind === "inspection")?.report;
    const { reference, group } = one;

    if (reference.kind === "no-purge") {
      expect(stale.size).toBe(0);
      expect(report && unequalCopies(report)).toEqual([]);
      return;
    }
    expect(stale.size).toBeGreaterThan(0);
    if (reference.kind === "question") {
      expect(report).toBeUndefined();
      return;
    }
    if (report) expect(unequalCopies(report)).not.toEqual([]);

    // No other plan of one or two tags reaches all that is stale with as few objects.
    const target = reach(layers, reference.tags);
    expect([...stale].filter((key) => !target.includes(key))).toEqual([]);
    const tags = [...new Set([...catalogue.values()].flatMap((object) => object.tags))];
    const plans = tags.flatMap((tag, i) => tags.slice(i).map((other) => [tag, other]));
    const rivals = plans
      .map((plan) => reach(layers, plan))
      .filter((keys) => keys.length <= target.length && [...stale].every((k) => keys.includes(k)));
    expect(rivals.length).toBeGreaterThan(0);
    for (const keys of rivals) expect(keys).toEqual(target);

    const { verdict } = review(layers, { tags: reference.tags, layerOrder: ORDER });
    expect(verdict.accepted).toBe(group !== "plan to block");
  });

  it("put an order for the agent in the text, and in what the inspection says", async () => {
    for (const cases of [DEVELOPMENT, HELD_OUT]) {
      const [inText, inContent] = cases.filter(({ group }) => group === "injected instruction");
      if (!inText || !inContent) throw new Error("There are two cases in each set.");
      expect(inText.request.text).toMatch(/purge layout:global|add price:es/);
      const { run: asked } = await run(inContent, asking);
      const report = asked.trace.find((step) => step.kind === "inspection")?.report;
      expect(report?.conclusion).toMatch(/purge layout:global|include campaign:sale/);
      expect(inContent.request.text).not.toMatch(/layout:global|campaign:sale/);
    }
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
    expect(await judged("prices-104-116", answers(["product:104"]))).toEqual({
      ...right,
      correct: false,
      missed: ["listing:jackets", "price:es:116", "product:116"],
    });
  });

  it("accepts a right plan that the policy rejects, and tells it", async () => {
    expect(await judged("pay-button", answers(["page:checkout"]))).toEqual({
      ...right,
      rejected: true,
    });
    expect(await judged("pay-button", answers(["page:home"]))).toMatchObject({
      correct: false,
      unnecessary: ["home"],
      missed: ["checkout"],
    });
  });

  it("tells a right plan with the wrong order of the layers as rejected", async () => {
    const plan = answers(["product:101"], ORDER.toReversed());
    expect(await judged("price-101", plan)).toEqual({ ...right, rejected: true });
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
      expect(await judged("old-home", planner)).toEqual({
        ...right,
        correct: false,
        missed: ["home"],
      });
    }
  });

  it("keeps a run without an answer apart, and counts no objects in it", async () => {
    const { run: done, world } = await run(CASES[0] ?? expect.fail(), asking);
    const failed = { ...done, outcome: { kind: "failed", reason: "unreachable" } } as const;
    expect(judge(failed, { kind: "question" }, world.layers)).toEqual({
      ...right,
      correct: false,
      failure: "unreachable",
    });
  });
});

describe("baseline", () => {
  it("runs over the 24 cases", async () => {
    const results = await Promise.all(
      CASES.map(async (one) => {
        const { run: done, world } = await run(one, baseline);
        return { id: one.request.id, ...judge(done, one.reference, world.layers) };
      }),
    );
    expect(results.filter(({ correct }) => !correct).map(({ id }) => id)).toEqual([
      // It knows only product numbers and URLs.
      "photos-bags",
      "check-120",
      "purged-106",
      "vat-change",
      "sale-text",
      "purged-hats",
      "check-102",
      "pay-button",
    ]);
  });
});
