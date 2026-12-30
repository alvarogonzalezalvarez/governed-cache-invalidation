import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import type { Planner } from "../../src/agent/planner.ts";
import { changeContent } from "../../src/domain/catalogue.ts";
import { LAYER_ORDER, type LayerName, type Layers } from "../../src/domain/layers.ts";
import { Session, type Run } from "../../src/ui/session.ts";
import { outcome, panelView } from "../../src/ui/views.ts";

/** What the views use of an element, so that a run that the page cannot reach can be drawn. */
class FakeElement {
  readonly tag: string;
  readonly attributes = new Map<string, string>();
  readonly children: (FakeElement | string)[] = [];
  readonly style = { setProperty: (): void => undefined };
  disabled = false;

  constructor(tag: string) {
    this.tag = tag;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: (FakeElement | string)[]): void {
    this.children.push(...children);
  }
  addEventListener(): void {}

  get nodeName(): string {
    return this.tag.toUpperCase();
  }
  get childNodes(): object[] {
    return this.children.map((child) =>
      typeof child === "string" ? { nodeName: "#text", childNodes: [], textContent: child } : child,
    );
  }
  get textContent(): string {
    return this.text;
  }
  get text(): string {
    return this.children.map((child) => (typeof child === "string" ? child : child.text)).join("");
  }
  /** This element and all under it, in the order of the page. */
  get all(): FakeElement[] {
    return [this, ...this.children.flatMap((c) => (typeof c === "string" ? [] : c.all))];
  }
}

beforeEach(() => {
  vi.stubGlobal("document", { createElement: (tag: string) => new FakeElement(tag) });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const nothing = (): void => undefined;

/** The panel after approving, when `meanwhile` changes while the plan waits. */
async function panel(request: string, tag?: string, meanwhile: readonly string[] = []) {
  const session = new Session(tag ? createFakePlanner({ [request]: [tag] }) : undefined);
  const run = await session.start(request);
  changeContent(session.world.catalogue, meanwhile);
  session.approve();
  expect(run.status).toBe("completed");
  return draw(session, run);
}

/** The panel after approving a plan for the tag, when the caches change before the agent answers. */
async function altered(request: string, tag: string, alter: (layers: Layers) => void) {
  const planner: Planner = {
    plan: async () => {
      alter(session.world.layers);
      return { kind: "plan", plan: { tags: [tag], layerOrder: ["redis", "varnish", "akamai"] } };
    },
  };
  const session = new Session(planner);
  const run = await session.start(request);
  session.approve();
  expect(run.status).toBe("completed");
  return draw(session, run);
}

function draw(session: Session, run: Run) {
  const root = new FakeElement("root");
  for (const view of panelView(run, session.world, {
    approve: nothing,
    decline: nothing,
    retry: nothing,
    useFake: nothing,
  })) {
    if (!(view instanceof FakeElement)) throw new Error("The view is not made of fake elements.");
    root.append(view);
  }
  const { all } = root;
  const texts = (matches: (element: FakeElement) => boolean) =>
    all.filter(matches).map(({ text }) => text);
  return {
    ofClass: (name: string) => texts(({ attributes }) => attributes.get("class") === name),
    ofTag: (name: string) => texts(({ tag: found }) => found === name),
    /** The elements of the class, to look inside them. */
    find: (name: string) => all.filter(({ attributes }) => attributes.get("class") === name),
    /** Where the first element with the class or tag is, in the order of the page. */
    place: (name: string) =>
      all.findIndex(({ tag, attributes }) => tag === name || attributes.get("class") === name),
    text: root.text,
    ids: all.flatMap(({ attributes }) => attributes.get("id") ?? []),
  };
}

const SPREAD =
  "This object was inspected because the refill spread its old copy from Redis, which lacks the tag product:103.";
const STALE =
  "This object was inspected because it is still stale and the refill spread no other object.";

describe("the inspected stale object in the panel", () => {
  it("is explained with the number of the others when one of 29 was spread", async () => {
    const { ofClass } = await panel("legal-footer", "product:103");
    expect(ofClass("conclusion")).toEqual([
      expect.stringMatching(/^Inspection of \/es\/category\/shoes after the purge: /),
    ]);
    expect(ofClass("chosen")).toEqual([`${SPREAD} 28 other stale objects remain.`]);
  });

  it("is explained when none was spread", async () => {
    const { ofClass } = await panel("price-101", "product:102");
    expect(ofClass("conclusion")).toEqual([
      expect.stringMatching(/^Inspection of \/es\/product\/101 after the purge: /),
    ]);
    expect(ofClass("chosen")).toEqual([`${STALE} 1 other stale object remains.`]);
  });

  it("follows the page of the request, and each term is defined once", async () => {
    const { ofClass, ofTag, ids, text } = await panel("old-name-108", undefined, ["product:103"]);
    expect(ofClass("conclusion")).toEqual([
      "Inspection after the purge: Every copy found equals the fresh answer.",
      expect.stringMatching(/^Inspection of \/es\/product\/103 after the purge: .* are different/),
    ]);
    expect(ofClass("chosen")).toEqual([STALE]);
    expect(text).not.toContain("other stale object");
    expect(ofClass("scope")).toEqual([
      "Each inspection covers one URL only. The verification covers every object in the caches.",
    ]);
    expect(ofTag("h3").filter((title) => title.startsWith("Inspection"))).toEqual([
      "Inspection of /es/product/108 after the purge",
      "Inspection of /es/product/103 after the purge",
    ]);
    expect(ofTag("dt")).toEqual(["Blast radius", "Node", "Fresh answer", "Refill"]);
    expect(ids).toEqual(["inspection", "inspection-2"]);
    // The third one is the report from before the purge, collapsed.
    expect(ofClass("copies")).toHaveLength(3);
    expect(ofClass("copies")[0]).not.toContain("Different");
    expect(ofClass("copies")[1]?.match(/Different/g)).toHaveLength(4);
  });

  it("is not shown when the stale object is the page of the request", async () => {
    const { ofClass } = await panel("old-name-108", "product:109");
    expect(ofClass("conclusion")).toHaveLength(1);
    expect(ofClass("chosen")).toEqual([]);
  });
});

const PAGE = "product:108";

describe("the cause in the summary", () => {
  it("names the cache and the tag that its copy lacks", async () => {
    const { ofClass } = await panel("rename-103");
    expect(ofClass("chosen")).toEqual([SPREAD]);
  });

  it("names no tag when the copy lacks none of the plan", async () => {
    const { ofClass, text } = await altered("old-name-108", "edge-only", ({ varnish, akamai }) => {
      const tags = [PAGE, "category:bags", "layout:global"];
      for (const node of varnish.nodes) node.store(PAGE, 1, tags);
      akamai.store(PAGE, 1, [...tags, "edge-only"]);
    });
    expect(ofClass("cause")).toEqual([
      "This page is still stale because the refill spread its old copy from Varnish.",
    ]);
    expect(text).toContain("which the plan did not reach there. On the next visit, Akamai copied");
  });

  it("explains the page that the request names", async () => {
    const { ofClass, text } = await altered("old-name-108", PAGE, ({ redis }) => {
      redis.purge(PAGE);
      redis.store(PAGE, 1, ["category:bags", "layout:global"]);
    });
    expect(ofClass("cause")).toEqual([
      "This page is still stale because the refill spread its old copy from Redis, which lacks the tag product:108.",
    ]);
    expect(ofClass("chosen")).toEqual([]);
    // The sentence about the refill gives the same cause.
    expect(text).toContain("Redis kept an old copy of “Product page 108”, because its copy there");
    expect(text).toContain("lacks the tag product:108. On the next visit");
  });

  it("is not stated when the refill did not spread the page", async () => {
    const { ofClass } = await panel("old-name-108", "product:109");
    expect(ofClass("conclusion")).toEqual([
      expect.stringMatching(/The CDN \(Akamai\) and Varnish node [12] are different/),
    ]);
    expect(ofClass("cause")).toEqual([]);
  });

  it("does not deny that the refill spread another object", async () => {
    // Akamai gets a fresh copy of the page from one node, and an old one of the listing.
    const { ofClass, text } = await altered("rename-103", "edge-only", ({ varnish, akamai }) => {
      varnish.nodes.forEach((node, i) => {
        node.store("listing:shoes", 1, []);
        node.store("product:103", i === 1 ? 1 : 2, []);
      });
      for (const key of ["product:103", "listing:shoes"]) akamai.store(key, 1, ["edge-only"]);
    });
    expect(text).toContain("Varnish kept an old copy of “Category listing: shoes”");
    expect(ofClass("chosen")).toEqual([
      "This object was inspected because it is still stale. 2 other stale objects remain.",
    ]);
  });

  it("comes after the conclusion and before the number of the others", async () => {
    const { find } = await panel("legal-footer", "product:103");
    const [conclusion, cause] = find("inspection")[0]?.children ?? [];
    expect(conclusion).toHaveProperty("text", expect.stringMatching(/category\/shoes.*different/));
    expect(cause).toHaveProperty("text", `${SPREAD} 28 other stale objects remain.`);
  });
});

const INSPECTED = ["Node", "Fresh answer"];

type Decision = (session: Session) => void;
const wait: Decision = () => undefined;
const decline: Decision = (session) => session.decline();
const failIn =
  (layer: LayerName): Decision =>
  (session) =>
    session.approve(layer);
const fail = failIn("varnish");
const approve: Decision = (session) => session.approve();

const REFILL =
  "The visits after a purge that make the caches store copies again, including an old one if a cache nearer the shop still holds it.";

const DEFINITIONS: Readonly<Record<string, string>> = {
  "Blast radius": "The share of a cache that a plan would purge: the policy allows up to 25%.",
  Protected: "A tag that no plan may purge, because a mistake there would cost too much.",
  Node: "One of the two Varnish servers behind a load balancer, each with its own copies.",
  "Fresh answer": "What the shop itself answers now, without any cache in between.",
  Refill: REFILL,
};

/** The panel of a run that ends in the question, after a query about the tag if there is one. */
async function asked(question: string, tag?: string) {
  const session = new Session({
    plan: async (_, client) => {
      if (tag) await client.callTool({ name: "inspect_tag", arguments: { tag } });
      return { kind: "question", question };
    },
  });
  return draw(session, await session.start("some-price"));
}

describe("the definitions", () => {
  it.each([
    ["a plan that waits", "price-101", wait, ["Blast radius"]],
    ["a page whose plan waits", "old-name-108", wait, ["Blast radius", ...INSPECTED]],
    ["a plan that the visitor rejects", "old-name-108", decline, ["Blast radius", ...INSPECTED]],
    ["a plan that the policy rejects", "checkout-copy", wait, ["Blast radius", "Protected"]],
    ["a partial failure", "old-name-108", fail, ["Blast radius", ...INSPECTED, "Refill"]],
    ["a refill", "price-101", approve, ["Blast radius", "Node", "Refill"]],
    ["a refill and a report", "rename-103", approve, ["Blast radius", ...INSPECTED, "Refill"]],
    ["no plan", "check-120", wait, INSPECTED],
    ["a question", "some-price", wait, []],
  ])(
    "are those of the panel, in one list out of the reports: %s",
    async (_, request, act, terms) => {
      const session = new Session();
      const run = await session.start(request);
      act(session);
      const { ofTag, find, place } = draw(session, run);
      expect(ofTag("dt")).toEqual(terms);
      expect(ofTag("dl")).toHaveLength(terms.length > 0 ? 1 : 0);
      const reports = [...find("report"), ...find("previous")].flatMap(({ all }) => all);
      expect(reports.filter(({ tag }) => tag === "dt")).toEqual([]);
      if (terms.length > 0) {
        expect(place("dl")).toBeGreaterThan(place("actions"));
        expect(place("dl")).toBeGreaterThan(place("table"));
        expect(place("dl")).toBeLessThan(place("trace"));
      }
    },
  );

  it("do not have the refill while a plan waits or once it is rejected", async () => {
    for (const act of [wait, decline]) {
      const session = new Session();
      const run = await session.start("price-101");
      act(session);
      const { ofTag, text } = draw(session, run);
      expect(ofTag("dt")).toEqual(["Blast radius"]);
      expect(text).not.toMatch(/refill/i);
    }
  });

  it.each(LAYER_ORDER)("have the refill when %s fails, and say the same", async (layer) => {
    const session = new Session();
    const run = await session.start("price-101");
    failIn(layer)(session);
    expect(run.status).toBe("partial-failure");
    const { ofTag, text } = draw(session, run);
    expect(text).toContain("no refill has run");
    expect(ofTag("th")).toContain("Refilled");
    expect(ofTag("dt")).toEqual(["Blast radius", "Refill"]);
    expect(ofTag("dd").at(-1)).toBe(REFILL);
  });

  it.each([
    ["blast radius", "Blast radius"],
    ["protected", "Protected"],
    ["node", "Node"],
    ["nodes", "Node"],
    ["fresh answer", "Fresh answer"],
    ["fresh answers", "Fresh answer"],
    ["refill", "Refill"],
    ["refills", "Refill"],
    ["refilled", "Refill"],
  ])("follow a text that says “%s”, in any case and between line breaks", async (form, term) => {
    const written = form.replace(" ", "\n  ");
    for (const used of [written, written.toUpperCase()]) {
      const { ofTag } = await asked(`Which <dd>${used}</dd>?`);
      expect(ofTag("dt")).toEqual([term]);
      expect(ofTag("dd")).toEqual([DEFINITIONS[term]]);
    }
  });

  it("are those of the first inspection when the plan is outdated", async () => {
    const session = new Session();
    const run = await session.start("old-name-108");
    session.world.layers.redis.purge("category:hats");
    session.approve();
    expect(run.status).toBe("outdated");
    const { ofTag, find, text } = draw(session, run);
    expect(ofTag("dt")).toEqual(["Blast radius", ...INSPECTED]);
    expect(find("inspection")[0]?.children[0]).toHaveProperty(
      "text",
      expect.stringMatching(/^Before this run: /),
    );
    expect(text.match(/Before this run/g)).toHaveLength(1);
  });

  it("do not follow part of a word", async () => {
    expect((await asked("Is it unprotected, or a nodeless prefill?")).ofTag("dt")).toEqual([]);
  });

  it("do not follow a term that is only inside something closed", async () => {
    const { ofTag, find } = await asked("Which product?", "refill");
    expect(find("trace")[0]?.text).toContain('{"tag":"refill"}');
    expect(ofTag("dt")).toEqual([]);
  });

  it("say what a refill is, and not that its copies are fresh", async () => {
    for (const request of ["price-101", "rename-103"]) {
      const { ofTag } = await panel(request);
      expect(ofTag("dd").at(-1)).toBe(REFILL);
    }
  });
});

const two = () => panel("old-name-108", undefined, ["product:103"]);

describe("two current inspections", () => {
  it("have each its summary, its control and its closed report, in this order", async () => {
    const { find, place } = await two();
    const classes = find("inspection")
      .slice(0, 2)
      .map(({ children }) =>
        children.map((child) =>
          typeof child === "string" ? child : child.attributes.get("class"),
        ),
      );
    expect(classes).toEqual([
      ["conclusion", "report"],
      ["conclusion", "chosen", "report"],
    ]);
    // Without a shared name, opening one does not close the other.
    for (const { attributes } of find("report")) expect([...attributes.keys()]).toEqual(["class"]);
    expect(place("scope")).toBeGreaterThan(place("report"));
    expect(place("previous")).toBeGreaterThan(place("scope"));
    expect(place("plan")).toBeGreaterThan(place("previous"));
  });

  it("name each control after its URL, out of the visible text", async () => {
    const controls = (await two()).find("report").map(({ children: [control] }) => control);
    const texts = controls.map((control) =>
      typeof control === "object"
        ? control.children.map((part) => (typeof part === "string" ? part : part.text))
        : [],
    );
    const parts = "the inspection: copies, footprint and limits";
    expect(texts).toEqual([
      [`Show ${parts}`, `Hide ${parts}`, " for /es/product/108"],
      [`Show ${parts}`, `Hide ${parts}`, " for /es/product/103"],
    ]);
  });
});

describe("the text of a planner", () => {
  it("only chooses which definitions are shown, and creates no element", async () => {
    const title = 'Is it the <b>node</b> or the refill? <img src="x" onerror="alert(1)">';
    const session = new Session({ plan: async () => ({ kind: "question", question: title }) });
    const run = await session.start("some-price");
    expect(outcome(run).title).toBe(title);
    const { ofTag } = draw(session, run);
    expect(ofTag("dt")).toEqual(["Node", "Refill"]);
    // The words are those of the same terms in a run of the fake, whatever this planner says.
    const fixed = (await panel("old-name-108")).ofTag("dd");
    for (const words of ofTag("dd")) expect(fixed).toContain(words);
    expect([...ofTag("b"), ...ofTag("img")]).toEqual([]);

    // The fake leads to neither of them in the same scenario.
    const fake = new Session();
    expect(draw(fake, await fake.start("some-price")).ofTag("dt")).toEqual([]);
  });

  it("is shown literally in the body and in the trace too", async () => {
    const reason = "The <i>node</i> did a refill.";
    const session = new Session({ plan: async () => ({ kind: "no-purge", reason }) });
    const { ofTag, text } = draw(session, await session.start("price-101"));
    expect(ofTag("i")).toEqual([]);
    expect(text).toContain(reason);
    expect(ofTag("dt")).toEqual(["Node", "Refill"]);
  });
});
