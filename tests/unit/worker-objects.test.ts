import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DurableObjectNamespace, DurableObjectState } from "cloudflare:workers";
import type { Day } from "../../src/worker/ledger.ts";
import type { State } from "../../src/worker/live-run.ts";
import type { Env } from "../../src/worker/objects.ts";
import type { Provider } from "../../src/worker/provider.ts";
import { inspectCall, provider, resultOf } from "./proxy-doubles.ts";

// The runtime exists only in Workers. The browser tests run the real objects.
vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    readonly ctx: unknown;
    readonly env: unknown;
    constructor(ctx: unknown, env: unknown) {
      this.ctx = ctx;
      this.env = env;
    }
  },
}));
const { BudgetObject, RunObject } = await import("../../src/worker/objects.ts");

function storage<Stored>() {
  const held: Partial<Stored> = {};
  const alarms: number[] = [];
  const ctx: DurableObjectState<Stored> = {
    id: { toString: () => "id" },
    storage: {
      kv: {
        get: (key) => held[key],
        put: (key, value) => {
          held[key] = value;
        },
        delete: (key) => delete held[key],
      },
      setAlarm: (time) => Promise.resolve(void alarms.push(time)),
      deleteAll: () => {
        for (const key in held) delete held[key];
        return Promise.resolve();
      },
    },
  };
  return { ctx, held, alarms };
}

/** A namespace with one object, or with none that a test may use. */
const namespace = <Stub>(stub?: Stub): DurableObjectNamespace<Stub> => {
  const get = () => {
    if (!stub) throw new Error("There is no such object.");
    return stub;
  };
  return { newUniqueId: () => "id", idFromString: (id) => id, get, getByName: get };
};

const TEN_MINUTES = 600_000;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("forgotten run", () => {
  it("holds nothing 10 minutes after it started, and its results are rejected", async () => {
    const model = provider(inspectCall("1"), inspectCall("2"), inspectCall("3"));
    class Run extends RunObject {
      protected override provider(): Provider {
        return model.double;
      }
    }
    const env: Env = { BUDGET: namespace(), RUNS: namespace() };
    const budget = new BudgetObject(storage<{ day: Day }>().ctx, env);
    const { ctx, held, alarms } = storage<{ run: State }>();
    const run = new Run(ctx, { ...env, BUDGET: namespace(budget) });

    const started = Date.now();
    await run.start("A text");
    vi.advanceTimersByTime(5000);
    await run.results(resultOf("1"));
    // Its results do not extend it.
    expect(alarms).toEqual([started + TEN_MINUTES]);
    expect(held).toHaveProperty("run");
    await run.alarm();
    expect(held).toEqual({});
    expect(await run.results(resultOf("2"))).toBeUndefined();
    expect(model.calls).toHaveLength(2);
  });
});
