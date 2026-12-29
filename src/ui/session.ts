import * as z from "zod";
import { createFakePlanner } from "../agent/fake-planner.ts";
import type { Planner, PlannerAnswer } from "../agent/planner.ts";
import { changeContent } from "../domain/catalogue.ts";
import { Executor, type Approval } from "../domain/executor.ts";
import { placeName, unequalCopies, type InspectionReport } from "../domain/inspection.ts";
import type { LayerName, Layers } from "../domain/layers.ts";
import { refill } from "../domain/refill.ts";
import { changedBy, REQUESTS } from "../domain/requests.ts";
import { review, type Review } from "../domain/review.ts";
import { chooseStale } from "../domain/stale-object.ts";
import type { TraceStep } from "../domain/trace.ts";
import { urlOf } from "../domain/urls.ts";
import { findStale, type StaleObjects } from "../domain/verification.ts";
import { createWorld, type World } from "../domain/world.ts";
import { connectClient, createServer } from "../mcp/server.ts";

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
  | { readonly kind: "question"; readonly question: string };

export interface Run {
  status: RunStatus;
  readonly outcome: RunOutcome;
  /** What happened before the run, when the scenario has a prepared starting state. */
  readonly before?: string;
  readonly trace: TraceStep[];
}

/** One visitor's shop and the current run. It is the only caller of the executor. */
export class Session {
  readonly #planner: Planner;
  #world: World = createWorld();
  #executor = new Executor(this.#world.layers);
  #run: Run | undefined;
  #approval: Approval | undefined;
  #attempt = 0;

  constructor(planner: Planner = createFakePlanner()) {
    this.#planner = planner;
  }

  get world(): World {
    return this.#world;
  }

  get run(): Run | undefined {
    return this.#run;
  }

  /** Discards the previous run and starts another one on the starting state of its request. */
  async start(requestId: string): Promise<Run> {
    const request = REQUESTS.find((candidate) => candidate.id === requestId);
    if (!request) throw new Error(`Unknown request: ${requestId}`);
    this.#reset(createWorld(undefined, request.past?.events));
    const { catalogue, layers, inspector } = this.#world;
    changeContent(catalogue, request.changes?.(catalogue) ?? [], request.edit);

    const { id, text, url } = request;
    const trace: TraceStep[] = [
      { kind: "request", id, text, changed: changedBy(request, catalogue) },
    ];
    const report = url === undefined ? undefined : inspector.inspect(url);
    if (report) trace.push({ kind: "inspection", moment: "before-plan", report });

    let answer: PlannerAnswer;
    try {
      const client = await connectClient(createServer(layers, report), (tool, args) => {
        trace.push({ kind: "mcp-call", tool, args });
      });
      answer = ANSWER.parse(
        await this.#planner.plan({ id, text }, client).finally(() => client.close()),
      );
    } catch (error) {
      // The content change and the inspection came first, so a failure leaves a clean shop.
      this.#reset(createWorld());
      throw error;
    }

    const outcome = conclude(layers, answer, report);
    if (outcome.kind === "plan") {
      const { plan, verdict, impact } = outcome.review;
      trace.push({ kind: "plan", plan }, { kind: "policy", verdict, impact });
    } else {
      trace.push(outcome);
    }
    this.#run = {
      status: startStatus(outcome),
      outcome,
      ...(request.past && { before: request.past.text }),
      trace,
    };
    return this.#run;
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

  #verify(run: Run, after: "purge" | "refill"): StaleObjects {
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

/** What the answer means for the run. The planner's word is compared with the inspection. */
function conclude(
  layers: Layers,
  answer: PlannerAnswer,
  report: InspectionReport | undefined,
): RunOutcome {
  if (answer.kind === "plan") return { kind: "plan", review: review(layers, answer.plan) };
  if (answer.kind === "question") return answer;
  return { ...answer, contradictedBy: report ? unequalCopies(report).map(placeName) : [] };
}

function startStatus(outcome: RunOutcome): RunStatus {
  if (outcome.kind === "plan") {
    return outcome.review.verdict.accepted ? "awaiting-approval" : "blocked";
  }
  if (outcome.kind === "question") return "question";
  return outcome.contradictedBy.length > 0 ? "contradicted" : "no-purge";
}
