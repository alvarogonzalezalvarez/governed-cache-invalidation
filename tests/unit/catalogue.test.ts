import { describe, expect, it } from "vitest";
import { changeContent, createCatalogue } from "../../src/domain/catalogue.ts";
import { fingerprint } from "../../src/domain/layers.ts";
import { createWorld } from "../../src/domain/world.ts";

const snapshot = (seed?: number) => JSON.stringify([...createCatalogue(seed).values()]);

describe("seed", () => {
  it("gives the same catalogue for the same seed, and another for another seed", () => {
    expect(snapshot()).toBe(snapshot());
    expect(snapshot(1)).not.toBe(snapshot(2));
  });

  it("has tags of different granularity", () => {
    const tags = new Set([...createCatalogue().values()].flatMap((object) => object.tags));
    for (const tag of ["product:101", "category:shoes", "price:es", "campaign:sale"]) {
      expect(tags).toContain(tag);
    }
  });
});

describe("reset", () => {
  it("returns content and layers to the seeded state", () => {
    const world = createWorld();
    const seeded = fingerprint(world.layers);
    changeContent(world.catalogue, ["product:101"]);
    world.layers.redis.purge("price:es");
    expect(fingerprint(world.layers)).not.toBe(seeded);

    const reset = createWorld();
    expect(fingerprint(reset.layers)).toBe(seeded);
    expect(reset.catalogue.get("product:101")?.version).toBe(1);
  });

  it("refuses a change to an unknown object", () => {
    expect(() => changeContent(createCatalogue(), ["product:999"])).toThrow("product:999");
  });
});
