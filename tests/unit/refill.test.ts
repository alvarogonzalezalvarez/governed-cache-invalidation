import { describe, expect, it } from "vitest";
import { changeContent } from "../../src/domain/catalogue.ts";
import { Executor } from "../../src/domain/executor.ts";
import { fingerprint, LAYER_ORDER } from "../../src/domain/layers.ts";
import { refill } from "../../src/domain/refill.ts";
import { review } from "../../src/domain/review.ts";
import { findStale } from "../../src/domain/verification.ts";
import { createWorld } from "../../src/domain/world.ts";

const PRODUCT_101 = ["listing:shoes", "price:es:101", "product:101"];
const PRODUCT_103 = ["listing:shoes", "price:es:103", "product:103"];

const withoutVersions = (value: string) => value.replaceAll(/"version":\d+/g, "");

/** Changes the objects, then purges the tag from every layer through the executor. */
function purged(tag: string, changed: readonly string[]) {
  const world = createWorld();
  const seeded = fingerprint(world.layers);
  changeContent(world.catalogue, changed);
  const executor = new Executor(world.layers);
  const approval = executor.approve(review(world.layers, { tags: [tag], layerOrder: LAYER_ORDER }));
  executor.execute(approval);
  return { ...world, seeded, executor, approval };
}

describe("refill", () => {
  it("brings back fresh copies from the shop, under the tags that each layer uses", () => {
    const { catalogue, layers, seeded } = purged("product:101", PRODUCT_101);
    const stored = refill(catalogue, layers, PRODUCT_101);
    for (const name of LAYER_ORDER) {
      expect(stored[name]).toEqual(PRODUCT_101.map((key) => ({ key, from: "shop" })));
      expect(layers[name].copies()).toHaveLength(55);
      expect(layers[name].keysForTag("product:101")).toEqual(PRODUCT_101);
    }
    expect(findStale(catalogue, layers)).toEqual({ redis: [], varnish: [], akamai: [] });
    // Only the versions differ from the seeded layers.
    expect(withoutVersions(fingerprint(layers))).toBe(withoutVersions(seeded));
  });

  it("spreads a stale copy that Redis kept", () => {
    const { catalogue, layers } = purged("product:103", PRODUCT_103);
    expect(findStale(catalogue, layers)).toEqual({
      redis: ["listing:shoes"],
      varnish: [],
      akamai: [],
    });
    const stored = refill(catalogue, layers, PRODUCT_103);
    const listing = { key: "listing:shoes", from: "redis" };
    expect(stored.redis).not.toContainEqual(expect.objectContaining({ key: "listing:shoes" }));
    expect(stored.varnish).toContainEqual(listing);
    expect(stored.akamai).toContainEqual(listing);
    expect(findStale(catalogue, layers)).toEqual({
      redis: ["listing:shoes"],
      varnish: ["listing:shoes"],
      akamai: ["listing:shoes"],
    });
  });

  it("makes a second execution of the approved plan change nothing", () => {
    const { catalogue, layers, executor, approval } = purged("product:101", PRODUCT_101);
    refill(catalogue, layers, PRODUCT_101);
    const before = fingerprint(layers);
    expect(executor.execute(approval).status).toBe("outdated");
    expect(fingerprint(layers)).toBe(before);
  });

  it("stores nothing for an object that every layer holds", () => {
    const { catalogue, layers } = createWorld();
    const before = fingerprint(layers);
    expect(refill(catalogue, layers, ["home"])).toEqual({ redis: [], varnish: [], akamai: [] });
    expect(fingerprint(layers)).toBe(before);
  });
});
