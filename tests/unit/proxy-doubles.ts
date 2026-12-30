import { Ledger, type Day, type Slot } from "../../src/worker/ledger.ts";
import { LiveRun, type Budget, type State } from "../../src/worker/live-run.ts";
import type { Answer, Provider } from "../../src/worker/provider.ts";
import { isSwitchedOn, type ProxyOptions } from "../../src/worker/proxy.ts";

/** Doubles of what the proxy gets from its platform and from the provider. */

export function memory<T>(): Slot<T> {
  let held: T | undefined;
  return {
    get: () => held,
    // A copy, as in a Durable Object.
    put: (value) => {
      held = structuredClone(value);
    },
    clear: () => {
      held = undefined;
    },
  };
}

export function budgetOf(cap?: number) {
  const ledger = new Ledger(memory<Day>(), Date.now, cap);
  const budget: Budget = {
    hasRoom: () => Promise.resolve(ledger.hasRoom()),
    reserve: () => Promise.resolve(ledger.reserve()),
    settle: (id, cost) => Promise.resolve(ledger.settle(id, cost)),
  };
  return { ledger, budget };
}

export const TOKENS = { input: 3000, output: 200 };

export const inspectCall = (id: string): Answer => ({
  kind: "tools",
  tokens: TOKENS,
  calls: [{ id, name: "inspect_tag", arguments: { tag: "product:101" } }],
  raw: [{ type: "thinking", signature: id }],
});
/** What `inspect_tag` returns, for the call of `inspectCall`. */
export const INSPECTED = JSON.stringify({
  tag: "product:101",
  layers: { redis: ["product:101"], varnish: [], akamai: [] },
});
export const resultOf = (id: string) => [{ id, content: INSPECTED, isError: false }];

type Next = Answer | (() => Promise<Answer>);

/** A provider that gives these answers in turn, and records its calls. */
export function provider(...answers: Next[]) {
  const calls: { turns: unknown; signal: AbortSignal }[] = [];
  const double: Provider = {
    count: () => Promise.resolve(3000),
    call: (turns, signal) => {
      calls.push({ turns, signal });
      const next = answers[calls.length - 1];
      if (!next) throw new Error("The provider has no more answers.");
      return typeof next === "function" ? next() : Promise.resolve(next);
    },
  };
  return { double, calls };
}

/** The proxy over runs in memory, as the Worker makes it over Durable Objects. */
export function proxyOf(model: Provider, setting: string | null | Error = "on", cap?: number) {
  const { ledger, budget } = budgetOf(cap);
  const runs = new Map<string, { run: LiveRun; slot: Slot<State> }>();
  const options: ProxyOptions = {
    isOn: () =>
      isSwitchedOn({
        get: () => (setting instanceof Error ? Promise.reject(setting) : Promise.resolve(setting)),
      }),
    create: () => {
      const slot = memory<State>();
      const run = new LiveRun({ slot, provider: model, budget });
      const id = `run-${runs.size + 1}`;
      runs.set(id, { run, slot });
      return { id, run };
    },
    find: (id) => runs.get(id)?.run,
  };
  return { options, ledger, runs };
}

export const post = (
  path: string,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
): Request =>
  new Request(`https://demo.example${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
