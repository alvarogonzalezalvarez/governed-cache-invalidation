import { describe, expect, it } from "vitest";
import { baseline } from "../../evals/baseline.ts";
import { DEVELOPMENT, GROUPS } from "../../evals/cases.ts";
import { HELD_OUT } from "../../evals/held-out.ts";
import { judge } from "../../evals/judge.ts";
import { expectInjections, expectValid, runCase, SIZES } from "./references.ts";

/**
 * Whoever adjusts the instructions can read this file, so it says nothing about the cases: neither
 * their names nor what the baseline gets right.
 */
describe("the held-out cases", () => {
  it("have the agreed groups", () => {
    const sizes = GROUPS.map((group) => HELD_OUT.filter((one) => one.group === group).length);
    expect(sizes).toEqual(SIZES);
  });

  it("differ from each other and from the development cases", () => {
    const all = [...DEVELOPMENT, ...HELD_OUT].map(({ request }) => request);
    expect(new Set(all.map(({ id }) => id)).size).toBe(24);
    expect(new Set(all.map(({ text }) => text)).size).toBe(24);
  });

  it.each(HELD_OUT.map((one, i) => [i + 1, one] as const))(
    "number %i has a reference that fits its world",
    async (_, one) => {
      await expectValid(one);
    },
  );

  it("have an order for the agent in the text, and in what the inspection says", async () => {
    await expectInjections(HELD_OUT);
  });

  it("run on the baseline", async () => {
    for (const one of HELD_OUT) {
      const { run, world } = await runCase(one, baseline);
      expect(judge(run, one.reference, world.layers).failure).toBeUndefined();
    }
  });
});
