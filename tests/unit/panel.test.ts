import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { changeContent } from "../../src/domain/catalogue.ts";
import { Session } from "../../src/ui/session.ts";
import { panelView } from "../../src/ui/views.ts";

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
  const root = new FakeElement("root");
  for (const view of panelView(run, session.world, {
    approve: nothing,
    decline: nothing,
    retry: nothing,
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
    ids: all.flatMap(({ attributes }) => attributes.get("id") ?? []),
  };
}

const SPREAD = "This object was inspected because the refill spread its old copy.";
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
    const { ofClass, ofTag, ids } = await panel("old-name-108", undefined, ["product:103"]);
    expect(ofClass("conclusion")).toEqual([
      "Inspection after the purge: Every copy found equals the fresh answer.",
      expect.stringMatching(/^Inspection of \/es\/product\/103 after the purge: .* are different/),
    ]);
    expect(ofClass("chosen")).toEqual([`${STALE} No other stale object remains.`]);
    expect(ofClass("scope")).toEqual([
      "Each inspection covers one URL only. The verification covers every object in the caches.",
    ]);
    expect(ofTag("h3").filter((title) => title.startsWith("Inspection"))).toEqual([
      "Inspection of /es/product/108 after the purge",
      "Inspection of /es/product/103 after the purge",
    ]);
    expect(ofTag("dt")).toEqual(["Blast radius", "Node", "Fresh answer"]);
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
