import * as z from "zod";
import { createFakePlanner } from "../agent/fake-planner.ts";
import {
  PlanningFailure,
  type Planner,
  type PlannerAnswer,
  type PlanningRequest,
} from "../agent/planner.ts";
import { changeContent } from "../domain/catalogue.ts";
import { Executor, type Approval } from "../domain/executor.ts";
import { placeName, unequalCopies } from "../domain/inspection.ts";
import type { LayerName } from "../domain/layers.ts";
import { refill } from "../domain/refill.ts";
import { changedBy, REQUESTS, type DemoRequest } from "../domain/requests.ts";
import { review, type Review } from "../domain/review.ts";
import { chooseStale } from "../domain/stale-object.ts";
import type { TraceStep } from "../domain/trace.ts";
import { urlOf } from "../domain/urls.ts";
import { findStale, type StaleObjects } from "../domain/verification.ts";
import { createWorld, type World } from "../domain/world.ts";
import { connectClient, createServer } from "../mcp/server.ts";
import { MODEL, NO_USAGE, type Failure, type Usage } from "../protocol/live.ts";

/** A planner may be a model, so its answer is checked before anything uses it. */
const ANSWER: z.ZodType<PlannerAnswer> = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("plan"),
    plan: z.object({ tags: z.array(z.string().min(1)).min(1), layerOrder: z.array(z.string()) }),
  }),
  z.object({ kind: z.literal("no-purge"), reason: z.string().trim().min(1) }),
  z.object({ kind: z.literal("question"), question: z.string().trim().min(1) }),
]);

export type RunStatus =
  | "planning"
  | "failed"
  | "no-purge"
  | "contradicted"
  | "question"
  | "awaiting-approval"
  | "blocked"
  | "declined"
  | "outdated"
  | "partial-failure"
  | "completed";

export type RunOutcome =
  | { readonly kind: "plan"; readonly review: Review }
  | {
      readonly kind: "no-purge";
      readonly reason: string;
      /** The copies that the inspection found different or incomplete, in words. */
      readonly contradictedBy: readonly string[];
    }
  | { readonly kind: "question"; readonly question: string }
  | { readonly kind: "planning" }
  /** A live run without a valid outcome. */
  | { readonly kind: "failed"; readonly reason: Failure };

export interface Run {
  status: RunStatus;
  outcome: RunOutcome;
  /** Whether a real model planned it. */
  readonly live: boolean;
  /** What happened before the run, when the scenario has a prepared starting state. */
  readonly before?: string;
  readonly trace: TraceStep[];
}

export interface SessionClock {
  /** In milliseconds. Only differences matter. */
  now(): number;
  /** Runs the task once, after so many milliseconds, unless it is cancelled before. */
  after(ms: number, task: () => void): () => void;
}

const CLOCK: SessionClock = {
  now: () => performance.now(),
  after: (ms, task) => {
    const timer = setTimeout(task, ms);
    return () => clearTimeout(timer);
  },
};

/** The planner of the live runs, and how long each of them may take without an outcome. */
export interface LivePlanning {
  readonly planner: Planner;
  readonly limit: number;
  readonly clock?: SessionClock;
}

interface Planning {
  readonly run: Run;
  readonly asked: PlanningRequest;
  readonly server: ReturnType<typeof createServer>;
}

/** One visitor's shop and the current run. It is the only caller of the executor. */
export class Session {
  readonly #planner: Planner;
  readonly #live: LivePlanning | undefined;
  readonly #requests: readonly DemoRequest[];
  #world: World = createWorld();
  #executor = new Executor(this.#world.layers);
  #run: Run | undefined;
  #approval: Approval | undefined;
  #attempt = 0;

  /** The requests are those of the page, except in the evals, which bring their own. */
  constructor(
    planner: Planner = createFakePlanner(),
    live?: LivePlanning,
    requests: readonly DemoRequest[] = REQUESTS,
  ) {
    this.#planner = planner;
    this.#live = live;
    this.#requests = requests;
  }

  get world(): World {
    return this.#world;
  }

  /** The current run, also while it is being planned. */
  get run(): Run | undefined {
    return this.#run;
  }

  /**
   * Discards the previous run and starts another one on the starting state of its request. With a
   * text, the live model plans for that text in place of the fake.
   */
  async start(requestId: string, text?: string): Promise<Run> {
    const request = this.#requests.find((candidate) => candidate.id === requestId);
    if (!request) throw new Error(`Unknown request: ${requestId}`);
    this.#reset(createWorld(undefined, request.past?.events));
    const { catalogue, layers, inspector } = this.#world;
    changeContent(catalogue, request.changes?.(catalogue) ?? [], request.edit);

    const asked: PlanningRequest = { id: request.id, text: text ?? request.text };
    const trace: TraceStep[] = [
      { kind: "request", ...asked, changed: changedBy(request, catalogue) },
    ];
    const report = request.url === undefined ? undefined : inspector.inspect(request.url);
    if (report) trace.push({ kind: "inspection", moment: "before-plan", report });
    const run: Run = {
      status: "planning",
      outcome: { kind: "planning" },
      live: text !== undefined,
      ...(request.past && { before: request.past.text }),
      trace,
    };
    this.#run = run;

    const planning = { run, asked, server: createServer(layers, report) };
    let answer: PlannerAnswer;
    try {
      answer = await (run.live ? this.#planLive(planning) : this.#plan(planning));
    } catch (error) {
      if (error instanceof PlanningFailure && run.live) {
        run.outcome = { kind: "failed", reason: error.reason };
        run.status = "failed";
        trace.push(run.outcome);
        return run;
      }
      // The content change and the inspection came first, so a failure leaves a clean shop.
      this.#reset(createWorld());
      throw error;
    }

    // The client of the agent is closed by now, so it cannot learn what comes next.
    if (answer.kind === "plan") {
      const reviewed = review(layers, answer.plan);
      const { plan, verdict, impact } = reviewed;
      trace.push({ kind: "plan", plan }, { kind: "policy", verdict, impact });
      run.outcome = { kind: "plan", review: reviewed };
    } else if (answer.kind === "question") {
      trace.push(answer);
      run.outcome = answer;
    } else {
      // Verified before the outcome is written down, because it can contradict it.
      this.#verify(run, "answer");
      const contradictedBy = report ? unequalCopies(report).map(placeName) : [];
      run.outcome = { ...answer, contradictedBy };
      trace.push(run.outcome);
    }
    run.status = startStatus(run);
    return run;
  }

  async #plan({ run, asked, server }: Planning): Promise<PlannerAnswer> {
    const client = await connectClient(server, (tool, args) => {
      run.trace.push({ kind: "mcp-call", tool, args });
    });
    return ANSWER.parse(await this.#planner.plan(asked, client).finally(() => client.close()));
  }

  /** Waits for the live model until its time is over. What it does later reaches nothing. */
  async #planLive({ run, asked, server }: Planning): Promise<PlannerAnswer> {
    if (!this.#live) throw new Error("The session has no live model.");
    const { planner, limit, clock = CLOCK } = this.#live;
    const started = clock.now();
    const controller = new AbortController();
    let open = true;
    let used: { readonly usage: Usage; readonly callsAtMost?: true } = { usage: NO_USAGE };
    const outOfTime = Promise.withResolvers<never>();
    const cancel = clock.after(limit, () => {
      outOfTime.reject(new PlanningFailure("no-answer-in-time"));
    });

    const client = await connectClient(server, (tool, args) => {
      if (open) run.trace.push({ kind: "mcp-call", tool, args });
    });
    const context = {
      signal: controller.signal,
      report: (usage: Usage, lastMayNotExist = false): void => {
        if (open) used = { usage, ...(lastMayNotExist && { callsAtMost: true }) };
      },
    };
    try {
      const given = await Promise.race([planner.plan(asked, client, context), outOfTime.promise]);
      const { data } = ANSWER.safeParse(given);
      if (!data) throw new PlanningFailure("unusable-answer");
      return data;
    } catch (error) {
      // The visitor gets a reason of the fixed list. Any other error left the run without an answer.
      throw error instanceof PlanningFailure ? error : new PlanningFailure("unreachable");
    } finally {
      open = false;
      cancel();
      const seconds = (clock.now() - started) / 1000;
      run.trace.push({ kind: "model", model: MODEL, ...used, seconds });
      controller.abort();
      await client.close();
    }
  }

  #reset(world: World): void {
    this.#world = world;
    this.#executor = new Executor(world.layers);
    this.#run = undefined;
    this.#approval = undefined;
    this.#attempt = 0;
  }

  /** The human says no. */
  decline(): void {
    const run = this.#expect("awaiting-approval");
    run.trace.push({ kind: "approval", decision: "rejected" });
    run.status = "declined";
  }

  /** The human says yes to the plan on screen. */
  approve(failing?: LayerName): void {
    const run = this.#expect("awaiting-approval");
    if (run.outcome.kind !== "plan") throw new Error("There is no plan to approve.");
    try {
      this.#approval = this.#executor.approve(run.outcome.review);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      run.trace.push({ kind: "approval", decision: "refused", reason });
      run.status = "outdated";
      return;
    }
    run.trace.push({ kind: "approval", decision: "approved" });
    this.#execute(run, this.#approval, failing);
  }

  /** Runs the approved plan again, without a new approval. */
  retry(failing?: LayerName): void {
    const run = this.#run;
    if (!run || !this.#approval) throw new Error("There is no approved plan to retry.");
    this.#execute(run, this.#approval, failing);
  }

  #execute(run: Run, approval: Approval, failing?: LayerName): void {
    this.#attempt += 1;
    const result = this.#executor.execute(approval, failing);
    run.trace.push({ kind: "execution", attempt: this.#attempt, result });
    run.status = result.status;
    if (result.status === "outdated") return;
    const stale = this.#verify(run, "purge");
    if (result.status !== "completed") return;

    // Every attempt counts: a retry removes nothing from the layers purged before it.
    const purged = run.trace.flatMap((step) =>
      step.kind === "execution" ? step.result.layers.flatMap(({ removed }) => removed) : [],
    );
    const { catalogue, layers, inspector } = this.#world;
    const stored = refill(catalogue, layers, purged);
    run.trace.push({ kind: "refill", stored });
    // Before the last verification, because an inspection can store a copy too.
    const named = run.trace.find((step) => step.kind === "inspection")?.report.url;
    for (const url of urlsToInspect(named, stale, chooseStale(catalogue, stale, stored))) {
      const report = inspector.inspect(url);
      run.trace.push({ kind: "inspection", moment: "after-refill", report });
    }
    this.#verify(run, "refill");
  }

  #verify(run: Run, after: "purge" | "refill" | "answer"): StaleObjects {
    const stale = findStale(this.#world.catalogue, this.#world.layers);
    run.trace.push({ kind: "verification", after, stale });
    return stale;
  }

  #expect(status: RunStatus): Run {
    if (this.#run?.status !== status) throw new Error(`There is no plan ${status}.`);
    return this.#run;
  }
}

/**
 * What to inspect after the refill: the URL that the request names and, unless that one is stale
 * itself, the chosen stale object.
 */
function urlsToInspect(
  named: string | undefined,
  stale: StaleObjects,
  chosen: string | undefined,
): string[] {
  const urls = named === undefined ? [] : [named];
  const namedIsStale = Object.values(stale).some((keys) =>
    keys.some((key) => urlOf(key) === named),
  );
  return chosen === undefined || namedIsStale ? urls : [...urls, urlOf(chosen)];
}

/** Whether the caches or the inspection say otherwise than an answer that no purge is needed. */
function isContradicted(contradictedBy: readonly string[], trace: readonly TraceStep[]): boolean {
  const stale = trace.flatMap((step) =>
    step.kind === "verification" ? Object.values(step.stale).flat() : [],
  );
  return contradictedBy.length > 0 || stale.length > 0;
}

/** How a run stands when the planner has answered. */
function startStatus({ outcome, trace }: Run): RunStatus {
  switch (outcome.kind) {
    case "plan":
      return outcome.review.verdict.accepted ? "awaiting-approval" : "blocked";
    case "no-purge":
      return isContradicted(outcome.contradictedBy, trace) ? "contradicted" : "no-purge";
    case "question":
    case "planning":
    case "failed":
      return outcome.kind;
    default:
      return outcome satisfies never;
  }
}
