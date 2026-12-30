import { createProxyConversation, type Conversation } from "../../src/agent/live-planner.ts";
import type { Planner, PlannerAnswer, PlanningContext } from "../../src/agent/planner.ts";
import { handle, type ProxyOptions } from "../../src/worker/proxy.ts";
import type { SessionClock } from "../../src/ui/session.ts";

/** The requests of the page answered by the real proxy, without a network. */
export const throughProxy = (options: ProxyOptions): Conversation =>
  createProxyConversation((path, init) => {
    if (typeof path !== "string") throw new Error("The page asks only for paths.");
    return handle(new Request(`https://demo.example${path}`, init), options);
  });

/** A clock that moves only when the test says so. */
export function simulatedClock() {
  let time = 0;
  const waiting = new Set<{ at: number; task: () => void }>();
  const clock: SessionClock = {
    now: () => time,
    after: (ms, task) => {
      const entry = { at: time + ms, task };
      waiting.add(entry);
      return () => waiting.delete(entry);
    },
  };
  return {
    clock,
    waiting,
    /** Moves the clock, and lets what was waiting for it go on. */
    advance: async (ms: number): Promise<void> => {
      time += ms;
      for (const entry of [...waiting].filter(({ at }) => at <= time)) {
        waiting.delete(entry);
        entry.task();
      }
      await settled();
    },
  };
}

/** Gives every pending promise the time to go on. */
export const settled = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

type Asked = Parameters<Planner["plan"]>;

/** A planner that answers when the test says so, whether or not somebody still waits for it. */
export function onDemand() {
  const asked: {
    request: Asked[0];
    client: Asked[1];
    context: PlanningContext;
    answer: (answer: PlannerAnswer) => void;
    fail: (error: Error) => void;
  }[] = [];
  const planner: Planner = {
    plan: (request, client, context) => {
      if (!context) throw new Error("A live planner gets a context.");
      const { promise, resolve, reject } = Promise.withResolvers<PlannerAnswer>();
      asked.push({ request, client, context, answer: resolve, fail: reject });
      return promise;
    },
  };
  const last = () => {
    const call = asked.at(-1);
    if (!call) throw new Error("Nobody has asked the planner.");
    return call;
  };
  return { planner, asked, last };
}
