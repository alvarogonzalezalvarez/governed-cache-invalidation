import { describe, expect, it } from "vitest";
import { Executor } from "../../src/domain/executor.ts";
import { fingerprint, LAYER_ORDER } from "../../src/domain/layers.ts";
import { review } from "../../src/domain/review.ts";
import { createWorld } from "../../src/domain/world.ts";

const plan = { tags: ["product:101"], layerOrder: LAYER_ORDER };

function approved() {
  const { layers } = createWorld();
  const executor = new Executor(layers);
  return { layers, executor, approval: executor.approve(review(layers, plan)) };
}

describe("executor", () => {
  it("purges in the mandatory order", () => {
    const { executor, approval } = approved();
    const { status, layers } = executor.execute(approval);
    expect(status).toBe("completed");
    expect(layers.map((result) => result.layer)).toEqual(["redis", "varnish", "akamai"]);
  });

  it("leaves the layers the same when the plan runs again", () => {
    const { layers, executor, approval } = approved();
    executor.execute(approval);
    const once = fingerprint(layers);
    const again = executor.execute(approval);
    expect(fingerprint(layers)).toBe(once);
    expect(again.layers.map((result) => result.status)).toEqual(Array(3).fill("already-purged"));
  });

  it.each(LAYER_ORDER)("stops at a failure of %s and resumes from it", (failing) => {
    const { layers, executor, approval } = approved();
    const first = executor.execute(approval, failing);
    expect(first.status).toBe("partial-failure");
    const at = LAYER_ORDER.indexOf(failing);
    expect(first.layers.map((result) => result.status)).toEqual(
      LAYER_ORDER.map((_, i) => (i < at ? "purged" : i === at ? "failed" : "not-attempted")),
    );

    const second = executor.execute(approval);
    expect(second.status).toBe("completed");
    expect(second.layers.map((result) => result.status)).toEqual(
      LAYER_ORDER.map((_, i) => (i < at ? "already-purged" : "purged")),
    );
    const clean = approved();
    clean.executor.execute(clean.approval);
    expect(fingerprint(layers)).toBe(fingerprint(clean.layers));
  });

  it("refuses a rejected plan", () => {
    const { layers } = createWorld();
    const before = fingerprint(layers);
    const rejected = review(layers, { tags: ["price:es"], layerOrder: LAYER_ORDER });
    expect(() => new Executor(layers).approve(rejected)).toThrow("policy rejects");
    expect(fingerprint(layers)).toBe(before);
  });

  it("refuses an approval of a plan made before the layers changed", () => {
    const { layers } = createWorld();
    const shown = review(layers, plan);
    layers.akamai.purge("category:hats");
    const changed = fingerprint(layers);
    expect(() => new Executor(layers).approve(shown)).toThrow("a new plan is required");
    expect(fingerprint(layers)).toBe(changed);
  });

  it("does nothing if the layers change between the approval and the execution", () => {
    const { layers, executor, approval } = approved();
    layers.akamai.purge("category:hats");
    const changed = fingerprint(layers);
    expect(executor.execute(approval).status).toBe("outdated");
    expect(fingerprint(layers)).toBe(changed);
  });

  it("refuses an approval if a copy has gained a tag of the plan", () => {
    const { layers } = createWorld();
    const shown = review(layers, plan);
    layers.akamai.store("checkout", 1, ["product:101"]);
    const changed = fingerprint(layers);
    expect(() => new Executor(layers).approve(shown)).toThrow("a new plan is required");
    expect(fingerprint(layers)).toBe(changed);
  });

  it("removes only objects that the plan showed, also across a retry", () => {
    const { layers } = createWorld();
    const executor = new Executor(layers);
    const shown = review(layers, plan);
    const approval = executor.approve(shown);
    const attempts = [executor.execute(approval, "varnish"), executor.execute(approval)];
    for (const { layer, keys } of shown.impact) {
      const removed = attempts.flatMap((attempt) =>
        attempt.layers.filter((result) => result.layer === layer).flatMap((r) => r.removed),
      );
      expect(removed).toEqual(keys);
    }
  });

  it("refuses an approval that it did not issue", () => {
    const { layers } = createWorld();
    expect(() => new Executor(layers).execute({ tags: ["product:101"] })).toThrow("No approval");
  });
});
