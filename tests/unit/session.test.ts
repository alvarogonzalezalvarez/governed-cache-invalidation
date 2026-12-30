import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { fingerprint, LAYER_ORDER } from "../../src/domain/layers.ts";
import { createWorld } from "../../src/domain/world.ts";
import { Session, type Run } from "../../src/ui/session.ts";
import { outcome } from "../../src/ui/views.ts";

/** The plan of a run that has one. */
const planned = (run: Run) => {
  if (run.outcome.kind !== "plan") throw new Error(`No plan: ${run.outcome.kind}`);
  return run.outcome.review;
};

const affected = (run: Run) => planned(run).impact.map(({ keys, total }) => [keys.length, total]);

/** The steps after the policy. A verification is named after what it follows. */
const kinds = (run: Run) =>
  run.trace
    .slice(run.trace.findIndex(({ kind }) => kind === "policy") + 1)
    .map((step) => (step.kind === "verification" ? step.after : step.kind));

describe("planner failure", () => {
  it("leaves content and layers as they were", async () => {
    const session = new Session({ plan: () => Promise.reject(new Error("no answer")) });
    const layers = fingerprint(session.world.layers);
    await expect(session.start("price-101")).rejects.toThrow("no answer");
    expect(session.world.catalogue.get("product:101")?.version).toBe(1);
    expect(fingerprint(session.world.layers)).toBe(layers);
    expect(session.run).toBeUndefined();
  });
});

describe("approval gate", () => {
  it("changes no layer until the human approves", async () => {
    const session = new Session();
    const before = fingerprint(session.world.layers);
    await session.start("price-101");
    expect(fingerprint(session.world.layers)).toBe(before);
  });

  it("changes no layer and records it when the human rejects", async () => {
    const session = new Session();
    const before = fingerprint(session.world.layers);
    const run = await session.start("price-101");
    session.decline();
    expect(fingerprint(session.world.layers)).toBe(before);
    expect(run.trace.at(-1)).toEqual({ kind: "approval", decision: "rejected" });
    expect(run.trace.map((step) => step.kind)).toEqual([
      "request",
      "mcp-call",
      "mcp-call",
      "mcp-call",
      "plan",
      "policy",
      "approval",
    ]);
    expect(() => session.approve()).toThrow();
  });

  it("offers no approval for a plan that the policy rejects", async () => {
    const session = new Session();
    const before = fingerprint(session.world.layers);
    await session.start("legal-footer");
    expect(() => session.approve()).toThrow();
    expect(fingerprint(session.world.layers)).toBe(before);
  });

  it("requires a new plan when the layers have changed", async () => {
    const session = new Session();
    const run = await session.start("price-101");
    session.world.layers.redis.purge("category:hats");
    const changed = fingerprint(session.world.layers);
    session.approve();
    expect(run.status).toBe("outdated");
    expect(outcome(run).title).toBe("The caches changed after the plan was made. Choose again.");
    expect(fingerprint(session.world.layers)).toBe(changed);
    expect(run.trace.at(-1)).toMatchObject({ kind: "approval", decision: "refused" });
  });
});

describe("every scenario starts clean", () => {
  const all = [
    [3, 55],
    [3, 55],
    [3, 55],
  ];

  it("after a rejected plan", async () => {
    const session = new Session();
    await session.start("vat-change");
    const run = await session.start("price-101");
    expect(affected(run)).toEqual(all);
    session.approve();
    expect(run.trace.at(-1)).toMatchObject({ stale: { redis: [], varnish: [], akamai: [] } });
  });

  it("when the same scenario runs twice", async () => {
    const session = new Session();
    await session.start("price-101");
    session.approve();
    expect(affected(await session.start("price-101"))).toEqual(all);
  });

  it("when the previous plan had no decision, without purging it", async () => {
    const session = new Session();
    await session.start("price-101");
    const abandoned = session.world;
    const before = fingerprint(abandoned.layers);
    const run = await session.start("rename-103");
    expect(fingerprint(abandoned.layers)).toBe(before);
    expect(session.run).toBe(run);
    expect(session.world.catalogue.get("product:101")?.version).toBe(1);
  });

  it("when the planner fails after another run", async () => {
    const planner = createFakePlanner({ "price-101": ["product:101"] });
    const session = new Session(planner);
    await session.start("price-101");
    await expect(session.start("rename-103")).rejects.toThrow("no answer");
    expect(session.run).toBeUndefined();
    expect(fingerprint(session.world.layers)).toBe(fingerprint(createWorld().layers));
    expect(() => session.retry()).toThrow("no approved plan");
  });
});

describe("refill of a run", () => {
  it("follows a completed execution, and a second verification follows it", async () => {
    const session = new Session();
    const run = await session.start("price-101");
    session.approve();
    expect(kinds(run)).toEqual(["approval", "execution", "purge", "refill", "refill"]);
    expect(session.world.layers.akamai.copies()).toHaveLength(55);
  });

  it("does not follow a rejection by the policy or by the human", async () => {
    const session = new Session();
    expect(kinds(await session.start("vat-change"))).toEqual([]);
    const run = await session.start("price-101");
    session.decline();
    expect(kinds(run)).toEqual(["approval"]);
  });

  it.each(LAYER_ORDER)("waits for the retry when %s fails", async (failing) => {
    const session = new Session();
    const run = await session.start("price-101");
    session.approve(failing);
    expect(kinds(run)).toEqual(["approval", "execution", "purge"]);
    const held = LAYER_ORDER.map((name) => session.world.layers[name].copies().length);
    const at = LAYER_ORDER.indexOf(failing);
    expect(held).toEqual(LAYER_ORDER.map((_, i) => (i < at ? 52 : 55)));

    session.retry();
    expect(run.status).toBe("completed");
    const refilled = run.trace.find((step) => step.kind === "refill");
    for (const name of LAYER_ORDER) {
      expect(refilled?.stored[name]).toHaveLength(3);
      expect(session.world.layers[name].copies()).toHaveLength(55);
    }
  });
});
