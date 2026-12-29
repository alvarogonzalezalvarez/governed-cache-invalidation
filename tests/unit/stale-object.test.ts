import { describe, expect, it } from "vitest";
import { createCatalogue } from "../../src/domain/catalogue.ts";
import type { Refill } from "../../src/domain/refill.ts";
import { chooseStale } from "../../src/domain/stale-object.ts";
import type { StaleObjects } from "../../src/domain/verification.ts";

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
