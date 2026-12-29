import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { Session } from "../../src/ui/session.ts";
import { inspectionsOf, outcome, previousTitle, refillSentences } from "../../src/ui/views.ts";

/** Approves a plan for the given tag, whatever the fake would have answered. */
async function completed(request: string, tag: string) {
  const session = new Session(createFakePlanner({ [request]: [tag] }));
  const run = await session.start(request);
  session.approve();
  expect(run.status).toBe("completed");
  return { run, world: session.world };
}

describe("the report in view", () => {
  it("is the second one when the purge does not cure the page", async () => {
    const { run } = await completed("old-name-108", "product:109");
    expect(outcome(run)).toEqual({
      tone: "warn",
      title: "Purged, but verification found 1 object still stale.",
    });
    const reports = run.trace.flatMap((step) => (step.kind === "inspection" ? [step.report] : []));
    expect(reports).toHaveLength(2);
    const shown = inspectionsOf(run);
    expect(shown?.current).toBe(reports[1]);
    expect(shown?.previous).toBe(reports[0]);
    expect(shown?.current.conclusion).toMatch(
      /^The CDN \(Akamai\) and Varnish node [12] are different in the field “name”\./,
    );
  });

  it("is the first one until the execution completes", async () => {
    const session = new Session();
    const run = await session.start("old-name-108");
    session.approve("varnish");
    expect(run.status).toBe("partial-failure");
    const shown = inspectionsOf(run);
    expect(shown?.current.conclusion).toContain("are different");
    expect(shown).not.toHaveProperty("previous");
  });

  it("does not exist when the request names no URL", async () => {
    expect(inspectionsOf((await completed("price-101", "product:101")).run)).toBeUndefined();
  });
});

describe("title of the collapsed report", () => {
  it.each([
    ["old-name-108", "2 of 4"],
    // Its inspection stored the fourth copy.
    ["size-guide-114", "3 of 3"],
    ["check-120", "0 of 4"],
  ])("counts the copies from before the inspection: %s", async (request, count) => {
    const run = await new Session().start(request);
    const report = inspectionsOf(run)?.current;
    if (!report?.known) throw new Error("There is no report.");
    expect(previousTitle(report)).toBe(
      `Inspection before the purge: ${count} cached copies did not match the shop`,
    );
  });
});

const ALWAYS =
  "The next visits stored the purged objects again. Each visit reached one of the two Varnish nodes: the other stores its own copy when a request reaches it.";
const SPREAD =
  "Redis kept an old copy of “Category listing: shoes”, because its copy there lacks the tag product:103. On the next visit, Varnish and Akamai copied it back from Redis. A tag missing in one cache is enough to undo the purge.";

describe("sentences about the refill", () => {
  it.each([
    ["no old copy", "price-101", "product:101", ["Every copy is fresh again."]],
    ["one that spread", "rename-103", "product:103", [SPREAD]],
    [
      "one that the plan did not reach",
      "old-name-108",
      "product:109",
      ["The plan did not reach 1 stale object."],
    ],
    [
      "both kinds",
      "legal-footer",
      "product:103",
      [SPREAD, "The plan did not reach 28 other stale objects."],
    ],
  ])("say the truth with %s", async (_, request, tag, sentences) => {
    const { run, world } = await completed(request, tag);
    const refill = run.trace.find((step) => step.kind === "refill");
    const last = run.trace.at(-1);
    if (!refill || last?.kind !== "verification") throw new Error("The run did not refill.");
    expect(refillSentences(refill.stored, last.stale, world, [tag])).toEqual([
      ALWAYS,
      ...sentences,
    ]);
  });
});
