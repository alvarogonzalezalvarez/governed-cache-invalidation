import { describe, expect, it } from "vitest";
import { CATEGORIES, createCatalogue } from "../../src/domain/catalogue.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { Session } from "../../src/ui/session.ts";
import { pagesOf } from "../../src/ui/shop-list.ts";
import { onDemand, settled } from "./live-doubles.ts";

/** Everything that the list shows, as text. */
const shown = (catalogue: Parameters<typeof pagesOf>[0]) => {
  const { categories, others } = pagesOf(catalogue);
  return JSON.stringify([[...categories], others]);
};

describe("what is in the shop", () => {
  it("names the 24 products by category, and the other pages", () => {
    const { categories, others } = pagesOf(createCatalogue());
    expect([...categories.keys()]).toEqual([...CATEGORIES]);
    expect([...categories.values()].map((products) => products.length)).toEqual([6, 6, 6, 6]);
    expect(categories.get("shoes")).toEqual(["101", "102", "103", "104", "105", "106"]);
    expect(others.toSorted()).toEqual([
      "Category listing: bags",
      "Category listing: hats",
      "Category listing: jackets",
      "Category listing: shoes",
      "Checkout page",
      "Home page",
    ]);
  });

  it("follows the catalogue: a new product, category and page appear in it", () => {
    const catalogue = createCatalogue();
    const add = (id: string, title: string, tags: string[]) =>
      catalogue.set(id, { id, title, tags, version: 1, history: [{}] });
    add("product:125", "Product page 125", ["product:125", "category:hats", "layout:global"]);
    add("product:201", "Product page 201", ["product:201", "category:socks", "layout:global"]);
    add("returns", "Returns page", ["page:returns", "layout:global"]);
    catalogue.delete("product:101");
    const { categories, others } = pagesOf(catalogue);
    expect(categories.get("hats")).toContain("125");
    expect(categories.get("socks")).toEqual(["201"]);
    expect(categories.get("shoes")).not.toContain("101");
    expect(others).toContain("Returns page");
  });

  it.each(REQUESTS.map(({ id }) => id))("is the same in every moment of %s", async (id) => {
    const initial = shown(createCatalogue());
    const { planner, last } = onDemand();
    const session = new Session(undefined, { planner, limit: 30_000 });
    expect(shown(session.world.catalogue)).toBe(initial);
    const running = session.start(id, "A text");
    await settled();
    expect(shown(session.world.catalogue)).toBe(initial);
    last().answer({
      kind: "plan",
      plan: { tags: ["product:110"], layerOrder: ["redis", "varnish", "akamai"] },
    });
    expect((await running).status).toBe("awaiting-approval");
    expect(shown(session.world.catalogue)).toBe(initial);
    session.approve();
    expect(shown(session.world.catalogue)).toBe(initial);
  });
});
