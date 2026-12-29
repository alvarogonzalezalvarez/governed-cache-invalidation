import { describe, expect, it } from "vitest";
import { changeContent, fieldsAt } from "../../src/domain/catalogue.ts";
import { Executor } from "../../src/domain/executor.ts";
import { fingerprint, LAYER_ORDER } from "../../src/domain/layers.ts";
import { refill } from "../../src/domain/refill.ts";
import { review } from "../../src/domain/review.ts";
import { keyOf, urlOf } from "../../src/domain/urls.ts";
import { findStale } from "../../src/domain/verification.ts";
import { visit } from "../../src/domain/visit.ts";
import { createWorld } from "../../src/domain/world.ts";

const PAGE = "product:101";

/** A shop where both Varnish nodes hold the page of product 101. */
function bothNodes() {
  const world = createWorld();
  for (const node of world.layers.varnish.nodes) {
    visit(world.catalogue, world.layers, PAGE, { through: "balancer", node });
  }
  return world;
}

/** The nodes that get the first requests of a new world. */
const order = (seed: number) => {
  const { varnish } = createWorld(seed).layers;
  return Array.from({ length: 20 }, () => varnish.nodes.indexOf(varnish.route()));
};

describe("two Varnish nodes", () => {
  it("count as one layer, which holds each object once", () => {
    const { layers } = bothNodes();
    expect(layers.varnish.nodes.map((node) => node.find(PAGE)?.version)).toEqual([1, 1]);
    expect(layers.varnish.copies()).toHaveLength(55);
    expect(layers.varnish.keysForTag(PAGE)).toEqual(["listing:shoes", "price:es:101", PAGE]);
  });

  it("are both reached by the purge of an approved plan", () => {
    const { layers } = bothNodes();
    const executor = new Executor(layers);
    const shown = review(layers, { tags: [PAGE], layerOrder: LAYER_ORDER });
    executor.execute(executor.approve(shown));
    for (const node of layers.varnish.nodes) {
      expect(node.contents().filter(({ tags }) => tags.includes(PAGE))).toEqual([]);
    }
  });

  it.each([0, 1] as const)("make the object stale once when only node %i is old", (old) => {
    const { catalogue, layers } = bothNodes();
    changeContent(catalogue, [PAGE]);
    for (const layer of [layers.redis, layers.akamai, layers.varnish.nodes[1 - old]]) {
      layer?.purge(PAGE);
      layer?.store(PAGE, 2, [PAGE]);
    }
    expect(findStale(catalogue, layers)).toEqual({ redis: [], varnish: [PAGE], akamai: [] });
  });

  it.each([0, 1] as const)("change the fingerprint when only node %i changes", (changed) => {
    const { layers } = bothNodes();
    const before = fingerprint(layers);
    layers.varnish.nodes[changed].purge(PAGE);
    expect(fingerprint(layers)).not.toBe(before);
  });

  it("are filled one at a time by the refill", () => {
    const { catalogue, layers } = bothNodes();
    for (const name of LAYER_ORDER) layers[name].purge(PAGE);
    refill(catalogue, layers, [PAGE]);
    expect(layers.varnish.nodes.filter((node) => node.find(PAGE))).toHaveLength(1);
  });

  it("get requests in the same order for the same seed, and both get some", () => {
    expect(order(1)).toEqual(order(1));
    expect(new Set(order(1))).toEqual(new Set([0, 1]));
  });
});

describe("copies", () => {
  it("have an id that no other copy of the world has", () => {
    const { layers } = bothNodes();
    const ids = LAYER_ORDER.flatMap((name) => layers[name].contents().map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("have an age", () => {
    const { layers, clock } = createWorld();
    const ages = LAYER_ORDER.map((name) => clock.now - (layers[name].find(PAGE)?.storedAt ?? 0));
    expect(ages).toEqual([3 * 3600, 3 * 3600, 4 * 60]);
  });
});

describe("URLs", () => {
  it("map to the objects of the shop, one to one", () => {
    const keys = [...createWorld().catalogue.keys()];
    expect(keys.map((key) => keyOf(urlOf(key)))).toEqual(keys);
    expect(new Set(keys.map(urlOf)).size).toBe(55);
    expect(urlOf("product:108")).toBe("/es/product/108");
    expect(keyOf("/es/product/108")).toBe("product:108");
  });

  it.each(["/es/product/999", "/", "product:108", "https://example.com/es"])(
    "do not include %s",
    (url) => expect(keyOf(url)).toBeUndefined(),
  );
});

/** The fields of a page before and after a change. */
const change = (edit?: Parameters<typeof changeContent>[2]) => {
  const { catalogue } = createWorld();
  changeContent(catalogue, [PAGE], edit);
  const page = catalogue.get(PAGE);
  if (!page) throw new Error("no page");
  return [fieldsAt(page, 1), fieldsAt(page, 2)] as const;
};

describe("fields", () => {
  it("get a new value", () => {
    const [before, after] = change({ set: "name" });
    expect(after["name"]).not.toBe(before["name"]);
    expect({ ...after, name: before["name"] }).toEqual(before);
  });

  it("are added", () => {
    const [before, after] = change({ add: "sizeGuide" });
    expect(before).not.toHaveProperty("sizeGuide");
    expect(after).toEqual({ ...before, sizeGuide: after["sizeGuide"] });
  });

  it("change with every content change, even without a named field", () => {
    const [before, after] = change();
    expect(after).not.toEqual(before);
    expect(Object.keys(after)).toEqual(Object.keys(before));
  });
});
