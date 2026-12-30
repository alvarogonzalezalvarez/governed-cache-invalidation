import {
  DurableObject,
  type DurableObjectNamespace,
  type DurableObjectState,
} from "cloudflare:workers";
import type { ToolResult } from "../protocol/live.ts";
import { Ledger, type Day, type Slot } from "./ledger.ts";
import { DAILY_CAP, RETENTION_MS } from "./limits.ts";
import { LiveRun, type Budget, type Progress, type State } from "./live-run.ts";
import type { Provider } from "./provider.ts";
import { handle, isSwitchedOn, type RunHandle } from "./proxy.ts";

export interface Env {
  readonly LIVE_SETTINGS?: { get(key: string): Promise<string | null> };
  readonly BUDGET: DurableObjectNamespace<Budget>;
  readonly RUNS: DurableObjectNamespace<RunHandle>;
  /** A secret that only the author sets. */
  readonly ANTHROPIC_API_KEY?: string;
}

const slot = <Stored, Key extends keyof Stored>(
  { storage: { kv } }: DurableObjectState<Stored>,
  key: Key,
): Slot<Stored[Key]> => ({
  get: () => kv.get(key),
  put: (value) => kv.put(key, value),
  clear: () => {
    kv.delete(key);
  },
});

/** The only place that knows what the day has cost. There is one for the whole demo. */
export class BudgetObject extends DurableObject<Env, { day: Day }> {
  protected get cap(): number {
    return DAILY_CAP;
  }

  get #ledger(): Ledger {
    return new Ledger(slot(this.ctx, "day"), Date.now, this.cap);
  }

  // Asynchronous for its callers only: nothing here waits, so no other call can come in between.
  hasRoom(): Promise<boolean> {
    return Promise.resolve(this.#ledger.hasRoom());
  }

  reserve(): Promise<string | undefined> {
    return Promise.resolve(this.#ledger.reserve());
  }

  settle(id: string, cost: number): Promise<void> {
    this.#ledger.settle(id, cost);
    return Promise.resolve();
  }
}

/** One run. It forgets all of it after 10 minutes, or as soon as the run has an outcome. */
export abstract class RunObject<
  Stored extends { run: State } = { run: State },
> extends DurableObject<Env, Stored> {
  protected abstract provider(): Provider;

  protected budget(): Budget {
    return this.env.BUDGET.getByName("day");
  }

  get #run(): LiveRun {
    return new LiveRun({
      slot: slot(this.ctx, "run"),
      provider: this.provider(),
      budget: this.budget(),
    });
  }

  async start(text: string): Promise<Progress> {
    await this.ctx.storage.setAlarm(Date.now() + RETENTION_MS);
    return this.#run.start(text);
  }

  results(results: readonly ToolResult[]): Promise<Progress | undefined> {
    return this.#run.results(results);
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}

/** Finds the object of a run. The runtime refuses an id that it did not give. */
function findRun({ RUNS }: Env, id: string): RunHandle | undefined {
  try {
    return RUNS.get(RUNS.idFromString(id));
  } catch {
    return undefined;
  }
}

export const answerApi = (
  request: Request,
  env: Env,
  isOn: () => Promise<boolean> = () => isSwitchedOn(env.LIVE_SETTINGS),
): Promise<Response> =>
  handle(request, {
    isOn,
    create: () => {
      const id = env.RUNS.newUniqueId();
      return { id: id.toString(), run: env.RUNS.get(id) };
    },
    find: (id) => findRun(env, id),
  });
