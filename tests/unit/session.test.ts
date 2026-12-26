import { describe, expect, it } from "vitest";
import { fingerprint } from "../../src/domain/layers.ts";
import { Session } from "../../src/ui/session.ts";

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
    expect(fingerprint(session.world.layers)).toBe(changed);
    expect(run.trace.at(-1)).toMatchObject({ kind: "approval", decision: "refused" });
  });
});
