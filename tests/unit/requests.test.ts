import { describe, expect, it } from "vitest";
import { LAYER_ORDER, type HeldCopy } from "../../src/domain/layers.ts";
import { createCatalogue } from "../../src/domain/catalogue.ts";
import { changedBy, REQUESTS } from "../../src/domain/requests.ts";
import { createWorld } from "../../src/domain/world.ts";

const brief = (copy: HeldCopy | undefined) =>
  copy && { version: copy.version, minutes: -copy.storedAt / 60 };

function prepare(id: string) {
  const request = REQUESTS.find((candidate) => candidate.id === id);
  if (!request) throw new Error(`Unknown request: ${id}`);
  const { catalogue, layers } = createWorld(undefined, request.past?.events);
  const [first, second] = layers.varnish.nodes;
  /** What each layer and node holds of an object, from the CDN to the shop. */
  const holds = (key: string) => ({
    akamai: brief(layers.akamai.find(key)),
    first: brief(first.find(key)),
    second: brief(second.find(key)),
    redis: brief(layers.redis.find(key)),
    shop: catalogue.get(key)?.version,
  });
  return { layers, holds };
}

/** The page, the price and the listing of each product. */
const showing = (products: readonly number[], listings: readonly string[]) =>
  [
    ...products.flatMap((product) => [`product:${product}`, `price:es:${product}`]),
    ...listings.map((category) => `listing:${category}`),
  ].toSorted();

describe("a new price", () => {
  const every = Array.from({ length: 24 }, (_, i) => 101 + i);
  it.each([
    ["price-101", 3, showing([101], ["shoes"])],
    ["some-price", 3, showing([110], ["bags"])],
    ["vat-change", 52, showing(every, ["shoes", "bags", "jackets", "hats"])],
  ] as const)("%s: changes the %i objects that show it, and no other", (id, size, expected) => {
    const request = REQUESTS.find((candidate) => candidate.id === id);
    if (!request) throw new Error(`Unknown request: ${id}`);
    const changed = changedBy(request, createCatalogue());
    expect(changed).toHaveLength(size);
    expect(changed.toSorted()).toEqual(expected);
  });
});

describe("prepared scenarios", () => {
  it("old-name-108: the page is old in one node and in the CDN, and the rest is fresh", () => {
    const { holds } = prepare("old-name-108");
    expect(holds("product:108")).toEqual({
      akamai: { version: 1, minutes: 4 },
      first: { version: 2, minutes: 50 },
      second: { version: 1, minutes: 150 },
      redis: { version: 2, minutes: 50 },
      shop: 2,
    });
    for (const key of ["price:es:108", "listing:bags"]) {
      expect(holds(key)).toEqual({
        akamai: { version: 2, minutes: 4 },
        first: { version: 2, minutes: 50 },
        second: undefined,
        redis: { version: 2, minutes: 50 },
        shop: 2,
      });
    }
  });

  it("size-guide-114: no copy of the page has the new field", () => {
    expect(prepare("size-guide-114").holds("product:114")).toEqual({
      akamai: { version: 1, minutes: 4 },
      first: { version: 1, minutes: 180 },
      second: undefined,
      redis: { version: 1, minutes: 180 },
      shop: 2,
    });
  });

  it("check-120: an inspection filled both nodes, and nothing is old", () => {
    expect(prepare("check-120").holds("product:120")).toEqual({
      akamai: { version: 1, minutes: 4 },
      first: { version: 1, minutes: 120 },
      second: { version: 1, minutes: 120 },
      redis: { version: 1, minutes: 120 },
      shop: 1,
    });
  });

  it("some-price: nothing happened before the run", () => {
    expect(REQUESTS.find(({ id }) => id === "some-price")?.past).toBeUndefined();
  });

  it.each(REQUESTS.map(({ id }) => id))("%s: every cache is full", (id) => {
    const { layers } = prepare(id);
    expect(LAYER_ORDER.map((name) => layers[name].copies().length)).toEqual([55, 55, 55]);
  });
});
