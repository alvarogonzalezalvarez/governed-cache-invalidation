import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import type { LayerName } from "../../src/domain/layers.ts";
import type { TraceStep } from "../../src/domain/trace.ts";
import { findStale } from "../../src/domain/verification.ts";
import { Session, type RunStatus } from "../../src/ui/session.ts";
import { answerOf, measure, planOf, residual, type Metrics } from "./metrics.ts";

interface Scenario {
  readonly name: string;
  readonly request: string;
  /** Layer that fails on the first attempt. */
  readonly failing?: LayerName;
  readonly status: RunStatus;
  readonly tags: readonly string[];
  readonly rules: readonly string[];
  readonly staleIn: readonly LayerName[];
  readonly metrics: Metrics;
  readonly steps: readonly TraceStep["kind"][];
}

const planned = ["request", "mcp-call", "mcp-call", "mcp-call", "plan", "policy"] as const;
const attempt = ["execution", "verification"] as const;
const refilled = ["refill", "verification"] as const;
const executed = [...planned, "approval", ...attempt, ...refilled] as const;

/** With an inspection, which the agent reads with one more call, and another after the refill. */
const inspected = [
  "request",
  "inspection",
  "mcp-call",
  ...planned.slice(1),
  "approval",
  ...attempt,
  "refill",
  "inspection",
  "verification",
] as const;

const SCENARIOS: readonly Scenario[] = [
  {
    name: "correct plan",
    request: "price-101",
    status: "completed",
    tags: ["product:101"],
    rules: [],
    staleIn: [],
    metrics: { precision: 1, unnecessary: 0, stale: 0, staleAfterRefill: 0 },
    steps: executed,
  },
  {
    name: "over-purge blocked",
    request: "vat-change",
    status: "blocked",
    tags: ["price:es", "category:shoes", "category:bags", "category:jackets", "category:hats"],
    rules: ["blast-radius"],
    staleIn: ["redis", "varnish", "akamai"],
    metrics: { precision: 1, unnecessary: 0, stale: 156 },
    // It inspects each of its five tags.
    steps: ["request", ...Array.from({ length: 7 }, () => "mcp-call" as const), "plan", "policy"],
  },
  {
    name: "protected tag blocked",
    request: "checkout-copy",
    status: "blocked",
    tags: ["page:checkout"],
    rules: ["protected-tag"],
    staleIn: ["redis", "varnish", "akamai"],
    metrics: { precision: 1, unnecessary: 0, stale: 3 },
    steps: planned,
  },
  {
    name: "under-purge detected",
    request: "rename-103",
    status: "completed",
    tags: ["product:103"],
    rules: [],
    staleIn: ["redis"],
    metrics: { precision: 1, unnecessary: 0, stale: 1, staleAfterRefill: 3 },
    // The stale listing is inspected too.
    steps: [...planned, "approval", ...attempt, "refill", "inspection", "verification"],
  },
  {
    name: "partial failure recovered",
    request: "price-101",
    failing: "varnish",
    status: "completed",
    tags: ["product:101"],
    rules: [],
    staleIn: [],
    metrics: { precision: 1, unnecessary: 0, stale: 0, staleAfterRefill: 0 },
    steps: [...planned, "approval", ...attempt, ...attempt, ...refilled],
  },
  {
    name: "old copy in one node",
    request: "old-name-108",
    status: "completed",
    tags: ["product:108"],
    rules: [],
    staleIn: [],
    metrics: { precision: 1, unnecessary: 0, stale: 0, staleAfterRefill: 0 },
    steps: inspected,
  },
  {
    name: "missing field",
    request: "size-guide-114",
    status: "completed",
    tags: ["product:114"],
    rules: [],
    staleIn: [],
    // Three objects in each of the three layers, of which only the page had changed.
    metrics: { precision: 1 / 3, unnecessary: 6, stale: 0, staleAfterRefill: 0 },
    steps: inspected,
  },
];

/** The requests that end without a plan, and what each eval reports. */
const ANSWERS = [
  {
    name: "copies of an earlier inspection",
    request: "check-120",
    status: "no-purge",
    outcome: "no purge needed",
    steps: ["request", "inspection", "mcp-call", "verification", "no-purge"],
  },
  {
    name: "question to the visitor",
    request: "some-price",
    status: "question",
    outcome: "question",
    steps: ["request", "mcp-call", "question"],
  },
] as const;

describe.each(SCENARIOS)("eval: $name", (scenario) => {
  it("behaves and measures as expected", async () => {
    const label = (what: string) => `${scenario.name}: ${what} regressed`;
    const session = new Session();
    const run = await session.start(scenario.request);
    if (run.status === "awaiting-approval") session.approve(scenario.failing);
    if (scenario.failing) {
      expect.soft(run.status, label("first attempt")).toBe("partial-failure");
      if (run.status === "partial-failure") session.retry();
    }

    const now = findStale(session.world.catalogue, session.world.layers);
    const stale = residual(run, now);
    const verified = run.trace.filter((step) => step.kind === "verification").at(-1);
    // What the run reports last is what the layers hold.
    if (verified) expect.soft(verified.stale, label("last verification")).toEqual(now);
    const metrics = measure(run, stale);
    console.info(`eval ${scenario.name}: ${JSON.stringify(metrics)}`);

    // Soft assertions, so that a failing run names every metric that regressed.
    expect.soft(metrics.precision, label("plan precision")).toBe(scenario.metrics.precision);
    expect
      .soft(metrics.unnecessary, label("unnecessarily affected objects"))
      .toBe(scenario.metrics.unnecessary);
    expect.soft(metrics.stale, label("residual stale content")).toBe(scenario.metrics.stale);
    expect
      .soft(metrics.staleAfterRefill, label("stale content after the refill"))
      .toBe(scenario.metrics.staleAfterRefill);
    expect.soft(run.status, label("status")).toBe(scenario.status);
    expect.soft(planOf(run).plan.tags, label("plan")).toEqual(scenario.tags);
    expect
      .soft(
        [...new Set(planOf(run).verdict.violations.map((violation) => violation.rule))],
        label("policy verdict"),
      )
      .toEqual(scenario.rules);
    expect
      .soft(
        Object.entries(stale).flatMap(([layer, keys]) => (keys.length ? [layer] : [])),
        label("stale layers"),
      )
      .toEqual(scenario.staleIn);
    expect
      .soft(
        run.trace.map((step) => step.kind),
        label("trace"),
      )
      .toEqual(scenario.steps);
  });
});

describe.each(ANSWERS)("eval: $name", (scenario) => {
  it("ends without a plan and reports its outcome", async () => {
    const label = (what: string) => `${scenario.name}: ${what} regressed`;
    const run = await new Session().start(scenario.request);
    const answer = answerOf(run);
    console.info(`eval ${scenario.name}: ${JSON.stringify(answer)}`);
    expect.soft(answer, label("outcome")).toEqual({ outcome: scenario.outcome });
    expect.soft(run.status, label("status")).toBe(scenario.status);
    expect
      .soft(
        run.trace.map((step) => step.kind),
        label("trace"),
      )
      .toEqual(scenario.steps);
  });
});

describe("eval metrics", () => {
  it("count 3 affected objects in each layer when only the page of product 114 changed", async () => {
    const run = await new Session().start("size-guide-114");
    const request = run.trace.find((step) => step.kind === "request");
    expect(request?.changed).toEqual(["product:114"]);
    expect(planOf(run).impact.map(({ keys }) => keys.length)).toEqual([3, 3, 3]);
  });

  it("detect a plan that purges more than the change needs", async () => {
    const planner = createFakePlanner({ "price-101": ["product:101", "product:102"] });
    const session = new Session(planner);
    const run = await session.start("price-101");
    const stale = findStale(session.world.catalogue, session.world.layers);
    expect(measure(run, stale)).toMatchObject({ precision: 0.6, unnecessary: 6 });
  });
});
