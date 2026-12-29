import { describe, expect, it } from "vitest";
import { changeContent } from "../../src/domain/catalogue.ts";
import { HOUR, MINUTE } from "../../src/domain/clock.ts";
import {
  unequalCopies,
  type InspectedCopy,
  type KnownReport,
} from "../../src/domain/inspection.ts";
import { Inspector, type Probes } from "../../src/domain/inspector.ts";
import { fingerprint, LAYER_ORDER, type HeldCopy } from "../../src/domain/layers.ts";
import { createProbes } from "../../src/domain/probes.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { keyOf, urlOf } from "../../src/domain/urls.ts";
import { createWorld, type PastEvent, type World } from "../../src/domain/world.ts";

const past = (id: string) => REQUESTS.find((request) => request.id === id)?.past?.events;

function inspect(world: World, url: string): KnownReport {
  const report = world.inspector.inspect(url);
  if (!report.known) throw new Error(`Unknown URL: ${url}`);
  return report;
}

const scenario = (id: string, url: string) => inspect(createWorld(undefined, past(id)), url);

const varnish = (report: KnownReport) => report.copies.filter(({ layer }) => layer === "varnish");
const one = (report: KnownReport, layer: InspectedCopy["layer"]) =>
  report.copies.find((copy) => copy.layer === layer);

const refuse = () => {
  throw new Error("a request was made");
};

describe("inspection by request", () => {
  it("gives the same report for the same starting state", () => {
    const url = "/es/product/108";
    expect(scenario("old-name-108", url)).toEqual(scenario("old-name-108", url));
  });

  it("asks nothing and stores nothing for an unknown URL", () => {
    const probes: Probes = {
      throughCdn: refuse,
      throughBalancer: refuse,
      redisEntry: refuse,
      shop: refuse,
    };
    const report = new Inspector(probes).inspect("/es/product/999");
    expect(report).toMatchObject({ known: false });
    expect(report.conclusion).toContain("not a URL of the shop");

    const world = createWorld();
    const before = fingerprint(world.layers);
    world.inspector.inspect("/es/product/999");
    expect(fingerprint(world.layers)).toBe(before);
  });
});

describe("state of each copy", () => {
  it("has the age, the time to live and what is left of it", () => {
    const report = scenario("check-120", "/es/product/120");
    for (const copy of varnish(report)) {
      expect(copy.before).toEqual({
        age: 2 * HOUR,
        lifetime: { declared: 12 * HOUR, left: 10 * HOUR },
        tags: ["category:hats", "layout:global", "product:120"],
      });
    }
    expect(one(report, "akamai")?.before).toMatchObject({
      age: 4 * MINUTE,
      lifetime: { declared: 10 * MINUTE, left: 6 * MINUTE },
    });
    expect(one(report, "redis")?.before).toEqual({
      age: 2 * HOUR,
      tags: ["category:hats", "layout:global", "product:120"],
    });
  });

  it("has no age when the layer did not hold the object", () => {
    const world = createWorld();
    for (const name of LAYER_ORDER) world.layers[name].purge("product:101");
    const report = inspect(world, "/es/product/101");
    expect(report.copies).toHaveLength(4);
    for (const copy of report.copies) {
      expect(copy).not.toHaveProperty("before");
      expect(copy.origin).toBe("this-inspection");
    }
  });
});

describe("nodes behind the load balancer", () => {
  it("are both reported when both answer", () => {
    const report = inspect(createWorld(), "/es/product/101");
    expect(report.nodesSeen).toBe(2);
    expect(varnish(report).map(({ node }) => node)).toEqual([1, 2]);
  });

  it("are not described as a whole when one never answers", () => {
    const { catalogue, layers, clock } = createWorld(undefined, [], () => 0);
    const probes = createProbes(catalogue, layers, clock);
    let requests = 0;
    const counted: Probes = {
      ...probes,
      throughBalancer: (url) => {
        requests += 1;
        return probes.throughBalancer(url);
      },
    };
    const report = new Inspector(counted).inspect("/es/product/101");
    if (!report.known) throw new Error("unknown");
    expect(requests).toBe(8);
    expect(report.nodesSeen).toBe(1);
    expect(varnish(report)).toHaveLength(1);
    expect(report.conclusion).toContain("1 of 2 Varnish nodes");
    expect(report.limits.join(" ")).toContain("1 of 2 Varnish nodes");
  });

  it("get no more requests once both have answered", () => {
    const answers = [0, 0, 1, 0, 0, 0, 0, 0] as const;
    let requests = 0;
    const world = createWorld(undefined, [], () => answers[requests++] ?? 0);
    inspect(world, "/es/product/101");
    expect(requests).toBe(3);
  });

  it("are noticed when only the request through the CDN reaches the second one", () => {
    let requests = 0;
    const world = createWorld(undefined, [], () => (requests++ < 8 ? 0 : 1));
    world.layers.akamai.purge("product:101");
    const report = inspect(world, "/es/product/101");
    expect(varnish(report)[1]).toMatchObject({ node: 2, origin: "this-inspection" });
  });
});

describe("comparison with the fresh answer", () => {
  it("names the CDN and one node as different, and the others as equal", () => {
    const report = scenario("old-name-108", "/es/product/108");
    const unequal = unequalCopies(report);
    expect(unequal.map(({ layer }) => layer)).toEqual(["akamai", "varnish"]);
    for (const { compared } of unequal) {
      expect(compared).toEqual({ comparison: "different", different: ["name"], missing: [] });
    }
    expect(report.conclusion).toBe(
      `The CDN (Akamai) and Varnish node ${unequal[1]?.node} are different in the field “name”. Varnish node ${3 - (unequal[1]?.node ?? 0)} and Redis equal the fresh answer.`,
    );
  });

  it("reports a missing field as incomplete, in every copy", () => {
    const report = scenario("size-guide-114", "/es/product/114");
    expect(report.copies).toHaveLength(4);
    for (const { compared } of report.copies) {
      expect(compared).toEqual({
        comparison: "incomplete",
        different: [],
        missing: ["sizeGuide"],
      });
    }
    expect(report.conclusion).toBe(
      "The CDN (Akamai), Varnish node 1, Varnish node 2 and Redis are incomplete: they lack the field “sizeGuide”.",
    );
  });

  it("calls a copy with both problems different, and names the missing fields too", () => {
    const world = createWorld();
    changeContent(world.catalogue, ["product:101"], { set: "name" });
    changeContent(world.catalogue, ["product:101"], { add: "sizeGuide" });
    const report = inspect(world, "/es/product/101");
    expect(one(report, "redis")?.compared).toEqual({
      comparison: "different",
      different: ["name"],
      missing: ["sizeGuide"],
    });
    expect(report.conclusion).toContain("in the field “name”, and they lack the field “sizeGuide”");
  });
});

describe("footprint", () => {
  it("names the copy that the inspection stored, and how it compares", () => {
    const report = scenario("size-guide-114", "/es/product/114");
    const stored = varnish(report).filter(({ before }) => !before);
    expect(stored).toHaveLength(1);
    expect(report.footprint).toEqual([
      `This inspection stored a copy in Varnish node ${stored[0]?.node}, which held none. The copy is incomplete: it lacks the field “sizeGuide”.`,
    ]);
  });

  it("attributes both Varnish copies to the inspection made 2 hours earlier", () => {
    const report = scenario("check-120", "/es/product/120");
    expect(varnish(report).map(({ origin }) => origin)).toEqual([
      "earlier-inspection",
      "earlier-inspection",
    ]);
    expect(report.footprint).toEqual([
      "This inspection stored no copy.",
      "An earlier inspection, and not a visitor, stored the copy in Varnish node 1, Varnish node 2 and Redis.",
    ]);
  });

  it("does not attribute a copy of the same age that the inspection did not record", () => {
    const url = "/es/product/120";
    const events: PastEvent[] = [
      { ago: 2 * HOUR, kind: "purge", tag: "product:120" },
      { ago: 2 * HOUR, kind: "visit", keys: ["product:120"], node: 0 },
      { ago: 2 * HOUR, kind: "inspection", url },
    ];
    const nodes = varnish(inspect(createWorld(undefined, events), url));
    expect(nodes.map(({ before }) => before?.age)).toEqual([2 * HOUR, 2 * HOUR]);
    expect(nodes).toHaveLength(2);
    expect(new Set(nodes.map(({ origin }) => origin))).toEqual(
      new Set(["earlier-inspection", "unknown"]),
    );
  });
});

describe("limits", () => {
  it.each(["/es", "/es/product/108", "/es/category/shoes"])("mention the CDN for %s", (url) => {
    const { limits } = inspect(createWorld(), url);
    expect(limits.join(" ")).toContain("Other edge servers may hold something else");
  });

  it.each([
    ["old-name-108", "/es/product/108"],
    ["size-guide-114", "/es/product/114"],
    ["check-120", "/es/product/120"],
  ])("say that the node numbers belong to one report: %s", (id, url) => {
    const limits = scenario(id, url).limits.join(" ");
    expect(limits).toContain("numbered in the order in which they answered");
    expect(limits).toContain("These numbers cannot be compared with those of another inspection");
  });
});

/** Places with an old version, with the ids of the layers instead of the numbers of the nodes. */
function truth({ catalogue, layers }: World, key: string) {
  const current = catalogue.get(key)?.version ?? 0;
  const old = (copy: HeldCopy | undefined) => copy !== undefined && copy.version < current;
  return {
    akamai: old(layers.akamai.find(key)),
    varnish: layers.varnish.nodes.filter((node) => old(node.find(key))).length,
    redis: old(layers.redis.find(key)),
  };
}

describe("the report agrees with the truth", () => {
  const states = REQUESTS.filter(({ url }) => url).map(({ id }) => id);

  it.each(states)("for every object of the shop: %s", (id) => {
    let old = 0;
    for (const key of createWorld().catalogue.keys()) {
      const world = createWorld(undefined, past(id));
      const report = inspect(world, urlOf(key));
      expect(keyOf(report.url)).toBe(key);
      expect(report.nodesSeen).toBe(2);
      const unequal = unequalCopies(report);
      const count = (layer: InspectedCopy["layer"]) =>
        unequal.filter((copy) => copy.layer === layer).length;
      expect(
        { akamai: count("akamai") > 0, varnish: count("varnish"), redis: count("redis") > 0 },
        key,
      ).toEqual(truth(world, key));
      for (const { before } of report.copies) {
        if (before?.lifetime) expect(before.lifetime.left).toBeGreaterThan(0);
      }
      old += unequal.length;
    }
    expect(old).toBe({ "old-name-108": 2, "size-guide-114": 4, "check-120": 0 }[id]);
  });
});
