import {
  MAX_CALLS,
  NO_USAGE,
  RUN_LIMIT_MS,
  withUnknownCall,
  type Failure,
  type Step,
  type ToolCall,
  type ToolResult,
  type Usage,
} from "../protocol/live.ts";
import type { Slot } from "./ledger.ts";
import { costOf, MAX_ARGUMENTS_LENGTH, MAX_COUNTED_TOKENS } from "./limits.ts";
import { logFailure } from "./provider-failure.ts";
import type { Answer, Provider, Turn } from "./provider.ts";
import { ENDING, endingStep, isResultOf } from "./tools.ts";

export interface Budget {
  /** Whether one more call fits now. It reserves nothing. */
  hasRoom(): Promise<boolean>;
  reserve(): Promise<string | undefined>;
  settle(id: string, cost: number): Promise<void>;
}

export interface State {
  readonly startedAt: number;
  readonly turns: readonly Turn[];
  /** The tool calls that wait for their results. */
  readonly pending: readonly Pick<ToolCall, "id" | "name">[];
  readonly usage: Usage;
}

export interface Progress {
  readonly step: Step;
  readonly usage: Usage;
}

export interface RunOptions {
  readonly slot: Slot<State>;
  readonly provider: Provider;
  readonly budget: Budget;
  readonly now?: () => number;
  /** How long the run may take, all its calls included. */
  readonly limit?: number;
}

class OutOfTime extends Error {}

/** One run: its conversation, its calls and its time. It does not know which provider it uses. */
export class LiveRun {
  readonly #slot: Slot<State>;
  readonly #provider: Provider;
  readonly #budget: Budget;
  readonly #now: () => number;
  readonly #limit: number;

  constructor({ slot, provider, budget, now = Date.now, limit = RUN_LIMIT_MS }: RunOptions) {
    this.#slot = slot;
    this.#provider = provider;
    this.#budget = budget;
    this.#now = now;
    this.#limit = limit;
  }

  start(text: string): Promise<Progress> {
    return this.#next({
      startedAt: this.#now(),
      turns: [{ kind: "request", text }],
      pending: [],
      usage: NO_USAGE,
    });
  }

  /** Answers nothing when these are not the results that the run waits for. */
  async results(results: readonly ToolResult[]): Promise<Progress | undefined> {
    const state = this.#slot.get();
    if (!state) return undefined;
    const byId = new Map(results.map((result) => [result.id, result]));
    const expected =
      state.pending.length > 0 &&
      byId.size === results.length &&
      byId.size === state.pending.length &&
      state.pending.every(({ id, name }) => {
        const result = byId.get(id);
        return result !== undefined && isResultOf(name, result);
      });
    if (!expected) return undefined;
    return this.#next({ ...state, turns: [...state.turns, { kind: "results", results }] });
  }

  /** The checks before a call go from the cheapest to the one that takes money. */
  async #next(before: State): Promise<Progress> {
    // Saved before the first wait, so that the same results cannot arrive twice.
    let state: State = { ...before, pending: [] };
    this.#slot.put(state);
    const fail = (reason: Failure): Progress => this.#end(state, { kind: "failed", reason });

    try {
      if (this.#left(state) <= 0) return fail("no-answer-in-time");
      if (state.usage.calls >= MAX_CALLS) return fail("too-many-steps");
      // Counting sends the text too, so a run that cannot go on is refused before it.
      if (!(await this.#budget.hasRoom())) return fail("daily-cap");
      const counted = await this.#within(state, (signal) =>
        this.#provider.count(state.turns, signal),
      );
      if (counted > MAX_COUNTED_TOKENS) return fail("input-too-large");

      const reservation = await this.#budget.reserve();
      if (reservation === undefined) return fail("daily-cap");
      if (this.#left(state) <= 0) {
        // Nothing was sent, so nothing was spent.
        await this.#budget.settle(reservation, 0);
        return fail("no-answer-in-time");
      }

      const { usage } = state;
      state = { ...state, usage: withUnknownCall(usage) };
      this.#slot.put(state);
      const answer = await this.#within(state, (signal) =>
        this.#provider.call(state.turns, signal),
      );
      if (answer.tokens) {
        const { input, output } = answer.tokens;
        const cost = costOf(input, output);
        await this.#budget.settle(reservation, cost);
        state = {
          ...state,
          usage: {
            ...usage,
            calls: usage.calls + 1,
            input: usage.input + input,
            output: usage.output + output,
            cost: usage.cost + cost,
          },
        };
      }
      return this.#conclude(state, answer);
    } catch (error) {
      if (error instanceof OutOfTime) return fail("no-answer-in-time");
      logFailure(error);
      return fail("unreachable");
    }
  }

  #conclude(state: State, answer: Answer): Progress {
    if (answer.kind === "declined") return this.#end(state, { kind: "failed", reason: "declined" });
    if (answer.kind === "unusable" || answer.calls.length === 0) {
      return this.#end(state, { kind: "failed", reason: "unusable-answer" });
    }
    const { calls, raw } = answer;
    const ending = calls.find(({ name }) => name === ENDING.name);
    if (ending) {
      // Together with another call, the model has not decided.
      const step = calls.length === 1 ? endingStep(ending.arguments) : undefined;
      return this.#end(state, step ?? { kind: "failed", reason: "unusable-answer" });
    }
    // The browser gets the arguments, so they are no place for a long text either.
    if (calls.some((call) => JSON.stringify(call.arguments).length > MAX_ARGUMENTS_LENGTH)) {
      return this.#end(state, { kind: "failed", reason: "unusable-answer" });
    }
    this.#slot.put({
      ...state,
      turns: [...state.turns, { kind: "answer", raw }],
      pending: calls.map(({ id, name }) => ({ id, name })),
    });
    return { step: { kind: "tools", calls: [...calls] }, usage: state.usage };
  }

  /** Nothing can follow, so the conversation is not kept. */
  #end({ usage }: State, step: Step): Progress {
    this.#slot.clear();
    return { step, usage };
  }

  #left({ startedAt }: State): number {
    return startedAt + this.#limit - this.#now();
  }

  /** Waits for the provider until the time of the run is over, and then aborts the request. */
  async #within<T>(state: State, task: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const end = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => {
          reject(new OutOfTime());
          controller.abort();
        },
        Math.max(0, this.#left(state)),
      );
    });
    try {
      return await Promise.race([task(controller.signal), end]);
    } finally {
      clearTimeout(timer);
    }
  }
}
