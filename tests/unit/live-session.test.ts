import { describe, expect, it } from "vitest";
import type { PlannerAnswer } from "../../src/agent/planner.ts";
import { fingerprint } from "../../src/domain/layers.ts";
import { NO_USAGE, withUnknownCall } from "../../src/protocol/live.ts";
import { Session, type Run } from "../../src/ui/session.ts";
import { onDemand, settled, simulatedClock } from "./live-doubles.ts";

const PLAN: PlannerAnswer = {
  kind: "plan",
  plan: { tags: ["product:101"], layerOrder: ["redis", "varnish", "akamai"] },
};
const LIMIT = 30_000;

function setup() {
  const model = onDemand();
  const time = simulatedClock();
  const session = new Session(undefined, {
    planner: model.planner,
    limit: LIMIT,
    clock: time.clock,
  });
  /** Starts a live run and waits until the planner has been asked. */
  const start = async (id: string) => {
    const ended = session.start(id, "A text");
    await settled();
    return { ended, ...model.last() };
  };
  /** All that a late answer could change. */
  const state = (run: Run) =>
    JSON.stringify([run.status, run.outcome, run.trace, fingerprint(session.world.layers)]);
  return { ...model, ...time, session, start, state };
}

const useOf = (run: Run) => run.trace.find((step) => step.kind === "model");

describe("run in planning", () => {
  it("is the current run, with its inspection and nothing of the run before", async () => {
    const { session, start } = setup();
    const before = await session.start("price-101");
    session.approve();
    expect(before.status).toBe("completed");
    const { ended, answer } = await start("old-name-108");
    expect(session.run).toMatchObject({ status: "planning", outcome: { kind: "planning" } });
    expect(session.run?.trace.map(({ kind }) => kind)).toEqual(["request", "inspection"]);
    answer({ kind: "question", question: "Which?" });
    expect(await ended).toBe(session.run);
  });

  it("gives the live planner the text of the visitor", async () => {
    const { start } = setup();
    const { answer, ended, request } = await start("price-101");
    expect(request).toEqual({ id: "price-101", text: "A text" });
    answer(PLAN);
    expect((await ended).status).toBe("awaiting-approval");
  });

  it("has no limit with the fake, which does not use the clock", async () => {
    const { session, waiting } = setup();
    const running = session.start("price-101");
    expect(waiting.size).toBe(0);
    expect(await running).toMatchObject({ live: false, status: "awaiting-approval" });
  });
});

describe("no outcome in time", () => {
  it("ends the run 30 seconds after its text was sent, and not before", async () => {
    const { session, start, advance } = setup();
    const { ended, context } = await start("price-101");
    await advance(LIMIT - 1);
    expect(session.run?.status).toBe("planning");
    expect(context.signal.aborted).toBe(false);
    await advance(1);
    const run = await ended;
    expect(run.outcome).toEqual({ kind: "failed", reason: "no-answer-in-time" });
    expect(context.signal.aborted).toBe(true);
    expect(useOf(run)).toMatchObject({ seconds: 30 });
  });

  it("counts the whole run, and not each of its calls", async () => {
    const { start, advance } = setup();
    const { ended, client, context } = await start("price-101");
    for (let calls = 1; calls <= 2; calls += 1) {
      await advance(14_000);
      await client.callTool({ name: "inspect_tag", arguments: { tag: "product:101" } });
      context.report({ ...NO_USAGE, calls, cost: 400 * calls });
    }
    await advance(2000);
    const run = await ended;
    expect(run.outcome).toMatchObject({ reason: "no-answer-in-time" });
    expect(useOf(run)).toMatchObject({ seconds: 30, usage: { calls: 2, cost: 800 } });
  });

  it("counts a call without an answer at its maximum", async () => {
    const { start, advance } = setup();
    const { ended, context } = await start("price-101");
    context.report(withUnknownCall(NO_USAGE));
    await advance(LIMIT);
    expect(useOf(await ended)).toMatchObject({ usage: { calls: 1, cost: 1800, unknown: 1 } });
  });

  it("leaves no timer behind when the answer arrives in time", async () => {
    const { start, waiting } = setup();
    const { ended, answer } = await start("price-101");
    answer(PLAN);
    await ended;
    expect(waiting.size).toBe(0);
  });
});

describe("late answers change nothing", () => {
  it("keeps the reason, the trace and the caches when a valid plan arrives late", async () => {
    const { session, start, advance, state } = setup();
    const { ended, answer, context } = await start("price-101");
    await advance(LIMIT);
    const run = await ended;
    const before = state(run);
    context.report({ ...NO_USAGE, calls: 4 });
    answer(PLAN);
    await settled();
    expect(state(run)).toBe(before);
    expect(run.outcome).toMatchObject({ reason: "no-answer-in-time" });
    expect(() => session.approve()).toThrow("no plan awaiting-approval");
  });

  it("does not touch the next run", async () => {
    const alone = setup();
    const expected = alone.state(await alone.session.start("rename-103"));

    const { session, start, advance, state } = setup();
    const { ended, answer, context } = await start("price-101");
    await advance(LIMIT);
    await ended;
    const second = await session.start("rename-103");
    context.report({ ...NO_USAGE, calls: 4 });
    answer(PLAN);
    await settled();
    expect(session.run).toBe(second);
    expect(state(second)).toBe(expected);
  });

  it("does not touch a next run that is still being planned, nor does its failure", async () => {
    const { session, start, advance } = setup();
    const first = await start("price-101");
    await advance(LIMIT);
    await first.ended;
    const second = await start("old-name-108");
    first.fail(new Error("late"));
    await settled();
    expect(session.run?.status).toBe("planning");
    second.answer({ kind: "question", question: "Which?" });
    expect((await second.ended).status).toBe("question");
  });

  it("rejects a late tool call, which does not reach the trace", async () => {
    const { start, advance, state } = setup();
    const { ended, client } = await start("price-101");
    await advance(LIMIT);
    const run = await ended;
    const before = state(run);
    await expect(
      client.callTool({ name: "inspect_tag", arguments: { tag: "product:101" } }),
    ).rejects.toThrow();
    expect(state(run)).toBe(before);
  });
});
