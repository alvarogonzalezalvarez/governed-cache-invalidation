import { createFakePlanner } from "../agent/fake-planner.ts";
import type { Planner } from "../agent/planner.ts";
import { changeContent } from "../domain/catalogue.ts";
import { Executor, type Approval } from "../domain/executor.ts";
import type { LayerName } from "../domain/layers.ts";
import { REQUESTS } from "../domain/requests.ts";
import { review, type Review } from "../domain/review.ts";
import type { TraceStep } from "../domain/trace.ts";
import { findStale } from "../domain/verification.ts";
import { createWorld, type World } from "../domain/world.ts";
import { connectClient, createServer } from "../mcp/server.ts";

export type RunStatus =
  | "awaiting-approval"
  | "blocked"
  | "declined"
  | "outdated"
  | "partial-failure"
  | "completed";

export interface Run {
  status: RunStatus;
  readonly review: Review;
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

  reset(): void {
    this.#world = createWorld();
    this.#executor = new Executor(this.#world.layers);
    this.#run = undefined;
    this.#approval = undefined;
  }

  async start(requestId: string): Promise<Run> {
    const request = REQUESTS.find((candidate) => candidate.id === requestId);
    if (!request) throw new Error(`Unknown request: ${requestId}`);
    const world = this.#world;
    const changed = request.changes(world.catalogue);

    const { id, text } = request;
    const trace: TraceStep[] = [{ kind: "request", id, text, changed }];
    const client = await connectClient(createServer(world.layers), (tool, args) => {
      trace.push({ kind: "mcp-call", tool, args });
    });
    const plan = await this.#planner.plan({ id, text }, client).finally(() => client.close());
    // Changed only once there is a plan, so that a planner failure leaves the shop as it was.
    changeContent(world.catalogue, changed);

    const shown = review(world.layers, plan);
    trace.push(
      { kind: "plan", plan: shown.plan },
      { kind: "policy", verdict: shown.verdict, impact: shown.impact },
    );
    this.#approval = undefined;
    this.#attempt = 0;
    this.#run = {
      status: shown.verdict.accepted ? "awaiting-approval" : "blocked",
      review: shown,
      trace,
    };
    return this.#run;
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
    try {
      this.#approval = this.#executor.approve(run.review);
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
    if (result.status !== "outdated") {
      const stale = findStale(this.#world.catalogue, this.#world.layers);
      run.trace.push({ kind: "verification", stale });
    }
  }

  #expect(status: RunStatus): Run {
    if (this.#run?.status !== status) throw new Error(`There is no plan ${status}.`);
    return this.#run;
  }
}
