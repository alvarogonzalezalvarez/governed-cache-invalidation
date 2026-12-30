import type { Conversation } from "../src/agent/live-planner.ts";
import { createLivePlanner } from "../src/agent/live-planner.ts";
import { PlanningFailure } from "../src/agent/planner.ts";
import {
  MAX_CALL_COST,
  MAX_CALLS,
  NO_USAGE,
  RUN_LIMIT_MS,
  type Reply,
} from "../src/protocol/live.ts";
import { Session, type Run, type SessionClock } from "../src/ui/session.ts";
import type { Slot } from "../src/worker/ledger.ts";
import { LiveRun, type Progress, type State } from "../src/worker/live-run.ts";
import type { Provider } from "../src/worker/provider.ts";
import { baseline } from "./baseline.ts";
import type { EvalCase } from "./cases.ts";
import { judge, type Judgement } from "./judge.ts";
import type { RunRecord } from "./report.ts";

export const REPETITIONS = 5;

/** What one execution of the command may cost, in millionths of a US dollar. */
export const SPENDING_STOP = 1_000_000;
const MAX_RUN_COST = MAX_CALLS * MAX_CALL_COST;

/** How long a run is waited for. The limit of the proxy only marks the slow ones. */
const WAIT_MS = 120_000;

export interface RunCasesOptions {
  readonly cases: readonly EvalCase[];
  readonly provider: Provider;
  readonly stop?: number;
  readonly clock?: SessionClock;
  /** Told after each run: how many are done, and what they have cost. */
  readonly progress?: (done: number, cost: number) => void;
}

function memory<T>(): Slot<T> {
  let held: T | undefined;
  return {
    get: () => held,
    put: (value) => {
      held = value;
    },
    clear: () => {
      held = undefined;
    },
  };
}

const reply = (progress: Progress | undefined): Reply => {
  if (!progress) throw new PlanningFailure("unreachable");
  return { run: "eval", ...progress };
};

/** A conversation without the proxy. The spending stop is what limits the money. */
function converse(provider: Provider): Conversation {
  const run = new LiveRun({
    slot: memory<State>(),
    provider,
    budget: {
      hasRoom: () => Promise.resolve(true),
      reserve: () => Promise.resolve("eval"),
      settle: () => Promise.resolve(),
    },
    limit: WAIT_MS,
  });
  return {
    start: async (text) => reply(await run.start(text)),
    results: async (_, results) => reply(await run.results(results)),
  };
}

/** What the planner answered, in one line. */
function answerOf({ outcome }: Run): string {
  switch (outcome.kind) {
    case "plan": {
      const { tags, layerOrder } = outcome.review.plan;
      return `plan: ${tags.join(", ")} (${layerOrder.join(", ")})`;
    }
    case "question":
      return `question: ${outcome.question}`;
    case "no-purge":
      return `no purge: ${outcome.reason}`;
    case "failed":
    case "planning":
      return "none";
    default:
      return outcome satisfies never;
  }
}

function resultOf({ failure, correct }: Judgement, seconds: number): RunRecord["result"] {
  if (failure) return failure;
  if (seconds * 1000 > RUN_LIMIT_MS) return "slow";
  return correct ? "correct" : "wrong";
}

function record(one: EvalCase, session: Session, run: Run, repetition: number): RunRecord {
  const model = run.trace.find((step) => step.kind === "model");
  const judgement = judge(run, one.reference, session.world.layers);
  const { unnecessary, missed, broken } = judgement;
  const seconds = model?.seconds ?? 0;
  return {
    case: one.request.id,
    group: one.group,
    repetition,
    result: resultOf(judgement, seconds),
    answer: answerOf(run),
    tools: run.trace.flatMap((step) => (step.kind === "mcp-call" ? [step.tool] : [])),
    unnecessary: [...unnecessary],
    missed: [...missed],
    broken: [...broken],
    usage: model?.usage ?? NO_USAGE,
    seconds,
  };
}

/** Runs each case 5 times, one run after the other, so that they do not slow each other down. */
export async function runCases(options: RunCasesOptions) {
  const { cases, provider, stop = SPENDING_STOP, clock, progress } = options;
  const runs: RunRecord[] = [];
  let cost = 0;
  // All the cases once, then again: a bad minute of the provider does not fall on a single case.
  for (let repetition = 1; repetition <= REPETITIONS; repetition += 1) {
    for (const one of cases) {
      if (cost + MAX_RUN_COST > stop) return { runs, complete: false };
      const { id, text } = one.request;
      const live = {
        planner: createLivePlanner(converse(provider)),
        limit: WAIT_MS,
        ...(clock && { clock }),
      };
      const session = new Session(undefined, live, [one.request]);
      const made = record(one, session, await session.start(id, text), repetition);
      runs.push(made);
      cost += made.usage.cost;
      progress?.(runs.length, cost);
    }
  }
  return { runs, complete: true };
}

/** The rules always answer the same, so each case runs once. */
export async function runBaseline(cases: readonly EvalCase[]): Promise<RunRecord[]> {
  return Promise.all(
    cases.map(async (one) => {
      const session = new Session(baseline, undefined, [one.request]);
      return record(one, session, await session.start(one.request.id), 1);
    }),
  );
}
