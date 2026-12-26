import { describe, expect, it } from "vitest";
import { changeContent } from "../../src/domain/catalogue.ts";
import { fingerprint, LAYER_ORDER, type Layer } from "../../src/domain/layers.ts";
import { findStale } from "../../src/domain/verification.ts";
import { createWorld } from "../../src/domain/world.ts";

const keys = (layer: Layer) => layer.copies().map((copy) => copy.key);

describe.each(LAYER_ORDER)("%s layer", (name) => {
  it("removes exactly the objects that carry the tag", () => {
    const layer = createWorld().layers[name];
    const before = keys(layer);
    const tagged = layer.keysForTag("category:bags");
    layer.purge("category:bags");
    expect(tagged).toHaveLength(7);
    expect(keys(layer)).toEqual(before.filter((key) => !tagged.includes(key)));
    expect(layer.keysForTag("category:bags")).toEqual([]);
  });

  it("is left in the same state by a second purge", () => {
    const { layers } = createWorld();
    layers[name].purge("product:101");
    const once = fingerprint(layers);
    layers[name].purge("product:101");
    expect(fingerprint(layers)).toBe(once);
  });

  it("serves an object stored again after the purge", () => {
    const layer = createWorld().layers[name];
    layer.purge("product:101");
    layer.store("product:101", 2, ["product:101"]);
    // Only key and version: Redis still lists the key under the other tags that it had.
    expect(layer.copies()).toContainEqual(
      expect.objectContaining({ key: "product:101", version: 2 }),
    );
  });
});

describe("under-purge", () => {
  it("is visible as a stale object in the layer that was not purged", () => {
    const { catalogue, layers } = createWorld();
    changeContent(catalogue, ["product:101"]);
    layers.redis.purge("product:101");
    layers.varnish.purge("product:101");
    expect(findStale(catalogue, layers)).toEqual({
      redis: [],
      varnish: [],
      akamai: ["product:101"],
    });
  });

  it("appears in the layer that tags an object differently", () => {
    const { catalogue, layers } = createWorld();
    changeContent(catalogue, ["product:103", "listing:shoes"]);
    for (const name of LAYER_ORDER) layers[name].purge("product:103");
    expect(findStale(catalogue, layers)).toEqual({
      redis: ["listing:shoes"],
      varnish: [],
      akamai: [],
    });
  });
});
