import type { Client } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { changeContent } from "../../src/domain/catalogue.ts";
import {
  placeName,
  unequalCopies,
  type InspectionReport,
  type KnownReport,
} from "../../src/domain/inspection.ts";
import { LAYER_ORDER } from "../../src/domain/layers.ts";
import { Session, type Run } from "../../src/ui/session.ts";

/** Approves the plan of the fake, or one with the given tag. */
async function completed(request: string, tag?: string): Promise<Run> {
  const session = new Session(tag ? createFakePlanner({ [request]: [tag] }) : undefined);
  const run = await session.start(request);
  session.approve();
  expect(run.status).toBe("completed");
  return run;
}

const inspections = (run: Run) => run.trace.filter((step) => step.kind === "inspection");

function known(report: InspectionReport | undefined): KnownReport {
  if (!report?.known) throw new Error("There is no report.");
  return report;
}

const second = (run: Run): KnownReport =>
  known(inspections(run).find(({ moment }) => moment === "after-refill")?.report);

const PLANNED = [
  ["old-name-108", "product:108"],
  ["size-guide-114", "product:114"],
] as const;

describe("inspection after the refill", () => {
  it("finds every copy equal once the old copy is cured", async () => {
    const report = second(await completed("old-name-108"));
    expect(report.conclusion).toBe("Every copy found equals the fresh answer.");
    expect(report.copies.map(placeName)).toEqual([
      "the CDN (Akamai)",
      "Varnish node 1",
      "Varnish node 2",
      "Redis",
    ]);
    expect(report.copies.map(({ compared }) => compared?.comparison)).toEqual(
      Array(4).fill("equal"),
    );
  });

  it("names the copies that a purge did not cure, as the last verification does", async () => {
    const run = await completed("old-name-108", "product:109");
    const unequal = unequalCopies(second(run));
    expect(unequal.map(({ layer }) => layer)).toEqual(["akamai", "varnish"]);
    expect(unequal.map(({ compared }) => compared?.comparison)).toEqual(["different", "different"]);
    expect(run.trace.at(-1)).toMatchObject({
      kind: "verification",
      after: "refill",
      stale: { redis: [], varnish: ["product:108"], akamai: ["product:108"] },
    });
  });

  it("attributes the surviving copy of the first one to an earlier inspection", async () => {
    const run = await completed("size-guide-114", "product:115");
    const first = known(inspections(run)[0]?.report);
    expect(first.copies.filter(({ origin }) => origin === "this-inspection")).toMatchObject([
      { layer: "varnish" },
    ]);
    const report = second(run);
    expect(report.copies.filter(({ origin }) => origin === "earlier-inspection")).toMatchObject([
      { layer: "varnish" },
    ]);
    expect(report.footprint).toContainEqual(
      expect.stringMatching(/^An earlier inspection, .* stored the copy in Varnish node [12]\.$/),
    );
  });

  it.each(PLANNED)("declares its copy in the node that the refill missed: %s", async (request) => {
    const report = second(await completed(request));
    const empty = report.copies.filter(({ before }) => !before);
    expect(empty).toMatchObject([{ layer: "varnish", origin: "this-inspection" }]);
    expect(report.footprint).toEqual([
      `This inspection stored a copy in Varnish node ${empty[0]?.node}, which held none. The copy equals the fresh answer.`,
    ]);
  });

  it("does not run when the request names no URL and nothing is stale", async () => {
    expect(inspections(await completed("price-101"))).toEqual([]);
  });

  it.each(LAYER_ORDER)("waits for the retry when %s fails", async (failing) => {
    const session = new Session();
    const run = await session.start("old-name-108");
    session.approve(failing);
    expect(run.status).toBe("partial-failure");
    expect(inspections(run)).toHaveLength(1);
    session.retry();
    expect(run.status).toBe("completed");
    expect(inspections(run)).toHaveLength(2);
    expect(unequalCopies(second(run))).toEqual([]);
  });

  it("does not run after a rejection, an outdated approval or a run without a plan", async () => {
    const session = new Session();
    const declined = await session.start("old-name-108");
    session.decline();
    expect(inspections(declined)).toHaveLength(1);

    const blocked = await new Session(
      createFakePlanner({ "old-name-108": ["layout:global"] }),
    ).start("old-name-108");
    expect(blocked.status).toBe("blocked");
    expect(inspections(blocked)).toHaveLength(1);

    const outdated = await session.start("old-name-108");
    session.world.layers.redis.purge("category:hats");
    session.approve();
    expect(outdated.status).toBe("outdated");
    expect(inspections(outdated)).toHaveLength(1);

    const unplanned = await session.start("check-120");
    expect(unplanned.status).toBe("no-purge");
    expect(inspections(unplanned)).toHaveLength(1);
  });

  it("does not run when the retry finds that the caches have changed", async () => {
    const session = new Session();
    const run = await session.start("old-name-108");
    session.approve("varnish");
    session.world.layers.akamai.purge("category:hats");
    session.retry();
    expect(run.status).toBe("outdated");
    expect(inspections(run)).toHaveLength(1);
  });

  it("stays out of reach of the agent", async () => {
    const fake = createFakePlanner();
    let kept: Client | undefined;
    let read: unknown;
    const session = new Session({
      async plan(request, client) {
        kept = client;
        read = (await client.callTool({ name: "read_inspection", arguments: {} }))
          .structuredContent;
        return fake.plan(request, client);
      },
    });
    const run = await session.start("old-name-108");
    session.approve();

    const approval = run.trace.findIndex(({ kind }) => kind === "approval");
    expect(run.trace.slice(approval).some(({ kind }) => kind === "mcp-call")).toBe(false);
    const said = JSON.stringify(read);
    expect(said).toContain(known(inspections(run)[0]?.report).conclusion);
    expect(said).not.toContain(second(run).conclusion);
    await expect(kept?.callTool({ name: "read_inspection", arguments: {} })).rejects.toThrow();
  });
});

const urls = (run: Run) =>
  inspections(run)
    .filter(({ moment }) => moment === "after-refill")
    .map(({ report }) => report.url);

const comparisons = ({ copies }: KnownReport) => copies.map(({ compared }) => compared?.comparison);

/** The content of the page of product 103 changes while the plan for product 108 waits. */
async function changedWhileWaiting(): Promise<Run> {
  const session = new Session();
  const run = await session.start("old-name-108");
  changeContent(session.world.catalogue, ["product:103"]);
  session.approve();
  expect(run.status).toBe("completed");
  return run;
}

describe("inspection of a stale object", () => {
  it("shows the copies and the missing tag of the one that the refill spread", async () => {
    const run = await completed("rename-103");
    expect(inspections(run)).toHaveLength(1);
    expect(urls(run)).toEqual(["/es/category/shoes"]);
    const report = second(run);
    expect(report.copies.map(({ layer }) => layer)).toEqual([
      "akamai",
      "varnish",
      "varnish",
      "redis",
    ]);
    expect(comparisons(report)).toEqual(Array(4).fill("different"));
    const tags = (wanted: string) =>
      report.copies.find(({ layer }) => layer === wanted)?.before?.tags;
    expect(tags("akamai")).toContain("product:103");
    expect(tags("redis")).toContain("product:102");
    expect(tags("redis")).not.toContain("product:103");
  });

  it("prefers the one that was spread among 29", async () => {
    const run = await completed("legal-footer", "product:103");
    const last = run.trace.at(-1);
    if (last?.kind !== "verification") throw new Error("The run did not verify.");
    expect(new Set(Object.values(last.stale).flat()).size).toBe(29);
    expect(urls(run)).toEqual(["/es/category/shoes"]);
  });

  it("takes the first of the catalogue when none was spread, every time", async () => {
    const run = await completed("price-101", "product:102");
    expect(urls(run)).toEqual(["/es/product/101"]);
    expect(inspections(await completed("price-101", "product:102"))).toEqual(inspections(run));
  });

  it("adds none when the stale object is the page of the request", async () => {
    expect(urls(await completed("old-name-108", "product:109"))).toEqual(["/es/product/108"]);
  });

  it("goes after the page of the request when another object changes meanwhile", async () => {
    const run = await changedWhileWaiting();
    expect(urls(run)).toEqual(["/es/product/108", "/es/product/103"]);
    const [page, other] = inspections(run).slice(1);
    expect(comparisons(known(page?.report))).toEqual(Array(4).fill("equal"));
    expect(comparisons(known(other?.report))).toEqual(Array(4).fill("different"));
  });

  it.each(LAYER_ORDER)("waits for the retry when %s fails", async (failing) => {
    const session = new Session();
    const run = await session.start("rename-103");
    session.approve(failing);
    expect(run.status).toBe("partial-failure");
    expect(inspections(run)).toEqual([]);
    session.retry();
    expect(run.status).toBe("completed");
    expect(urls(run)).toEqual(["/es/category/shoes"]);
    expect(run.trace.slice(-3).map(({ kind }) => kind)).toEqual([
      "refill",
      "inspection",
      "verification",
    ]);
  });

  it("stays out of reach of the agent when the request names no URL", async () => {
    const fake = createFakePlanner();
    let kept: Client | undefined;
    let read: unknown;
    const session = new Session({
      async plan(request, client) {
        kept = client;
        read = await client.callTool({ name: "read_inspection", arguments: {} });
        return fake.plan(request, client);
      },
    });
    const run = await session.start("rename-103");
    session.approve();
    expect(urls(run)).toEqual(["/es/category/shoes"]);
    expect(read).toBeDefined();
    expect(JSON.stringify(read)).not.toContain("/es/category/shoes");
    await expect(kept?.callTool({ name: "read_inspection", arguments: {} })).rejects.toThrow();
  });

  it("makes no MCP call after the approval", async () => {
    for (const run of [await completed("rename-103"), await changedWhileWaiting()]) {
      const approval = run.trace.findIndex(({ kind }) => kind === "approval");
      expect(run.trace.slice(approval).some(({ kind }) => kind === "mcp-call")).toBe(false);
    }
  });
});

describe("second inspection in the trace", () => {
  it("has two between the refill and the last verification", async () => {
    const run = await changedWhileWaiting();
    expect(run.trace.slice(-4)).toMatchObject([
      { kind: "refill" },
      { kind: "inspection", moment: "after-refill", report: { url: "/es/product/108" } },
      { kind: "inspection", moment: "after-refill", report: { url: "/es/product/103" } },
      { kind: "verification", after: "refill" },
    ]);
    expect(inspections(run).map(({ moment }) => moment)).toEqual([
      "before-plan",
      "after-refill",
      "after-refill",
    ]);
  });

  it("has one when the request names no URL", async () => {
    expect((await completed("rename-103")).trace.slice(-3)).toMatchObject([
      { kind: "refill" },
      { kind: "inspection", moment: "after-refill", report: { url: "/es/category/shoes" } },
      { kind: "verification", after: "refill" },
    ]);
  });

  it.each(PLANNED)(
    "is between the refill and the last verification, apart from the first: %s",
    async (request) => {
      const run = await completed(request);
      expect(run.trace.slice(-3)).toMatchObject([
        { kind: "refill" },
        { kind: "inspection", moment: "after-refill", report: { known: true } },
        { kind: "verification", after: "refill" },
      ]);
      expect(inspections(run).map(({ moment }) => moment)).toEqual(["before-plan", "after-refill"]);
    },
  );
});
