import { describe, expect, it } from "vitest";
import type { Planner, PlannerAnswer } from "../../src/agent/planner.ts";
import { fingerprint } from "../../src/domain/layers.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { createWorld } from "../../src/domain/world.ts";
import { Session } from "../../src/ui/session.ts";
import { outcome } from "../../src/ui/views.ts";

/** Answers always the same, and records what the caches held when it was asked. */
function planner(answer: PlannerAnswer, session: () => Session) {
  const seen: string[] = [];
  const plan: Planner["plan"] = async () => {
    seen.push(fingerprint(session().world.layers));
    return answer;
  };
  return { plan, seen };
}

const noPurge: PlannerAnswer = { kind: "no-purge", reason: "All is well." };

/** Edits in place the report that it read, and then says that all is well. */
const tamper: Planner["plan"] = async (_, client) => {
  const result = await client.callTool({ name: "read_inspection", arguments: {} });
  const read: unknown = result.structuredContent;
  if (typeof read !== "object" || !read || !("report" in read)) throw new Error("no report");
  const { report } = read;
  if (typeof report !== "object" || !report || !("copies" in report)) throw new Error("no copies");
  if (!Array.isArray(report.copies)) throw new Error("no copies");
  report.copies.length = 0;
  Object.assign(report, { conclusion: "All is well." });
  return noPurge;
};

describe("outcomes without a plan", () => {
  it.each(["check-120", "some-price"])("%s changes no layer once the agent starts", async (id) => {
    const answer: PlannerAnswer =
      id === "check-120" ? noPurge : { kind: "question", question: "Which one?" };
    const { plan, seen } = planner(answer, () => session);
    const session: Session = new Session({ plan });
    const run = await session.start(id);
    expect(run.outcome.kind).toBe(answer.kind);
    expect(fingerprint(session.world.layers)).toBe(seen[0]);
    expect(() => session.approve()).toThrow("no plan awaiting-approval");
    expect(() => session.decline()).toThrow("no plan awaiting-approval");
    expect(() => session.retry()).toThrow("no approved plan");
    expect(run.trace.map(({ kind }) => kind)).not.toContain("policy");
  });

  it("says that no purge is needed for product 120, and why", async () => {
    const run = await new Session().start("check-120");
    expect(run.status).toBe("no-purge");
    expect(run.outcome).toMatchObject({ kind: "no-purge", contradictedBy: [] });
    expect(outcome(run).title).toBe("No purge needed. Every copy equals the fresh answer.");
  });

  it("asks which product has a new price", async () => {
    const run = await new Session().start("some-price");
    expect(run.status).toBe("question");
    expect(outcome(run).title).toBe("Which product has a new price?");
  });

  it("is contradicted when the inspection found a different copy, which it names", async () => {
    const session = new Session({ plan: () => Promise.resolve(noPurge) });
    const run = await session.start("old-name-108");
    expect(run.status).toBe("contradicted");
    expect(run.outcome).toMatchObject({
      contradictedBy: ["the CDN (Akamai)", expect.stringMatching(/^Varnish node [12]$/)],
    });
    expect(run.trace.at(-1)).toMatchObject(run.outcome);
    expect(outcome(run).title).toContain("The inspection contradicts the agent");
  });

  it("is contradicted even when the planner alters the report that it read", async () => {
    const run = await new Session({ plan: tamper }).start("old-name-108");
    expect(run.status).toBe("contradicted");
    const inspection = run.trace.find((step) => step.kind === "inspection");
    expect(inspection?.report.conclusion).toContain("are different");
  });

  it("is contradicted by incomplete copies too", async () => {
    const session = new Session({ plan: () => Promise.resolve(noPurge) });
    const run = await session.start("size-guide-114");
    expect(run.status).toBe("contradicted");
    expect(run.outcome).toHaveProperty("contradictedBy.length", 4);
  });
});

describe("inspection of a run", () => {
  it("comes before the first MCP call, with its report", async () => {
    const run = await new Session().start("old-name-108");
    expect(run.trace.slice(0, 3)).toMatchObject([
      { kind: "request" },
      { kind: "inspection", report: { url: "/es/product/108", known: true } },
      { kind: "mcp-call", tool: "read_inspection" },
    ]);
  });

  it("runs only when the request names a URL", async () => {
    for (const { id, url, text } of REQUESTS) {
      const run = await new Session().start(id);
      expect(run.trace.some(({ kind }) => kind === "inspection")).toBe(url !== undefined);
      expect(text.includes("/es/")).toBe(url !== undefined);
    }
  });

  it("is the same when a prepared scenario runs twice", async () => {
    const session = new Session();
    const report = async () =>
      (await session.start("check-120")).trace.find((step) => step.kind === "inspection")?.report;
    const first = await report();
    expect(first).toMatchObject({
      footprint: [expect.any(String), expect.stringContaining("An earlier inspection")],
    });
    expect(await report()).toEqual(first);
  });
});

describe("planner failure after an inspection", () => {
  const invalid = [
    ["an error", () => Promise.reject(new Error("no answer"))],
    // What a model could return, whatever its type says.
    ["no reason", () => Promise.resolve({ kind: "no-purge", reason: " " } as const)],
    [
      "no tags",
      () => Promise.resolve({ kind: "plan", plan: { tags: [], layerOrder: [] } } as const),
    ],
  ] as const;

  it.each(invalid)("leaves a clean shop: %s", async (_, plan) => {
    const session = new Session({ plan });
    await expect(session.start("size-guide-114")).rejects.toThrow();
    expect(session.run).toBeUndefined();
    expect(session.world.catalogue.get("product:114")?.version).toBe(1);
    expect(fingerprint(session.world.layers)).toBe(fingerprint(createWorld().layers));
  });
});

/** A run with this answer, and its verifications. It checks that nothing changed a layer. */
const startVerified = async (id: string, answer: PlannerAnswer = noPurge) => {
  const { plan, seen } = planner(answer, () => session);
  const session: Session = new Session({ plan });
  const run = await session.start(id);
  const verified = run.trace.filter((step) => step.kind === "verification");
  expect(fingerprint(session.world.layers)).toBe(seen[0]);
  return { run, verified };
};

describe("verified answer without a purge", () => {
  it("is contradicted when the price of product 101 is stale in the three layers", async () => {
    const { run, verified } = await startVerified("price-101");
    expect(run.status).toBe("contradicted");
    expect(verified).toHaveLength(1);
    expect(verified[0]).toMatchObject({ after: "answer" });
    const stale = verified.flatMap((step) => Object.values(step.stale));
    expect(stale.every((keys) => keys.length > 0)).toBe(true);
    expect(new Set(stale.flat()).size).toBe(3);
    expect(outcome(run)).toMatchObject({
      tone: "warn",
      title: "Verification contradicts the agent, which said: “All is well.”",
    });
  });

  it("is not contradicted for the page of product 120", async () => {
    const { run, verified } = await startVerified("check-120");
    expect(run.status).toBe("no-purge");
    expect(verified).toEqual([
      { kind: "verification", after: "answer", stale: { redis: [], varnish: [], akamai: [] } },
    ]);
  });

  it("does not follow a question", async () => {
    const { verified } = await startVerified("price-101", {
      kind: "question",
      question: "Which one?",
    });
    expect(verified).toEqual([]);
  });
});
