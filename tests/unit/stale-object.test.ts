import { describe, expect, it } from "vitest";
import { createCatalogue } from "../../src/domain/catalogue.ts";
import { refill, type Refill } from "../../src/domain/refill.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { chooseStale, spreadCause } from "../../src/domain/stale-object.ts";
import type { StaleObjects } from "../../src/domain/verification.ts";
import { createWorld } from "../../src/domain/world.ts";

const catalogue = createCatalogue();
const NOTHING = { redis: [], varnish: [], akamai: [] };

const stale = (keys: readonly string[]): StaleObjects => ({ ...NOTHING, redis: keys });
/** Akamai stored a copy of each one that Redis still held. */
const spread = (keys: readonly string[]): Refill => ({
  ...NOTHING,
  akamai: keys.map((key) => ({ key, from: "redis" as const })),
});

describe("choice of the stale object", () => {
  it("is nothing when nothing is stale, whatever the refill stored", () => {
    expect(chooseStale(catalogue, NOTHING, NOTHING)).toBeUndefined();
    expect(chooseStale(catalogue, NOTHING, spread(["home"]))).toBeUndefined();
  });

  it.each([
    [
      "the one that was spread",
      ["product:101", "listing:shoes"],
      ["listing:shoes"],
      "listing:shoes",
    ],
    [
      "the first of several that were spread",
      ["product:101", "home", "listing:bags", "price:es:107"],
      ["home", "listing:bags", "price:es:107"],
      "price:es:107",
    ],
    [
      "the first of all when none was spread",
      ["listing:shoes", "price:es:102", "product:103", "product:102"],
      [],
      "product:102",
    ],
  ])("is %s, in any order of the lists", (_, found, copied, expected) => {
    expect(chooseStale(catalogue, stale(found), spread(copied))).toBe(expected);
    expect(chooseStale(catalogue, stale(found.toReversed()), spread(copied.toReversed()))).toBe(
      expected,
    );
  });

  it("does not take a copy that came from the shop for one that was spread", () => {
    const refilled: Refill = { ...NOTHING, akamai: [{ key: "listing:shoes", from: "shop" }] };
    expect(chooseStale(catalogue, stale(["listing:shoes", "product:102"]), refilled)).toBe(
      "product:102",
    );
  });

  it("finds an object that is stale in one layer only", () => {
    expect(chooseStale(catalogue, { ...NOTHING, akamai: ["checkout"] }, NOTHING)).toBe("checkout");
  });
});

describe("cause of a stale object", () => {
  const PAGE = "product:108";
  const events = REQUESTS.find(({ id }) => id === "old-name-108")?.past?.events;

  /** One Varnish node holds an old copy of the page, and the other a fresh one. */
  const afterEdgePurge = (node: 0 | 1) => {
    const world = createWorld(undefined, events, () => node);
    world.layers.akamai.purge(PAGE);
    return { world, stored: refill(world.catalogue, world.layers, [PAGE]) };
  };

  it("is the old copy that the refill found in Varnish", () => {
    const { world, stored } = afterEdgePurge(1);
    expect(spreadCause(stored, PAGE, world, [PAGE])).toEqual({
      from: "varnish",
      to: ["akamai"],
      lacks: [],
    });
  });

  it("is not a fresh copy that spread while an old one stays in the other node", () => {
    const { world, stored } = afterEdgePurge(0);
    expect(stored.akamai).toEqual([{ key: PAGE, from: "varnish" }]);
    expect(spreadCause(stored, PAGE, world, [PAGE])).toBeUndefined();
  });
});
