import { expect } from "vitest";
import type { EvalCase } from "../../evals/cases.ts";
import type { Planner } from "../../src/agent/planner.ts";
import { affectedObjects, blastRadius } from "../../src/domain/blast-radius.ts";
import { unequalCopies } from "../../src/domain/inspection.ts";
import { LAYER_ORDER, type Layers } from "../../src/domain/layers.ts";
import { review } from "../../src/domain/review.ts";
import { findStale } from "../../src/domain/verification.ts";
import { validText } from "../../src/protocol/live.ts";
import { Session } from "../../src/ui/session.ts";

/** Runs a case on the real session, until somebody would have to approve its plan. */
export async function runCase({ request }: EvalCase, planner: Planner) {
  const session = new Session(planner, undefined, [request]);
  return { run: await session.start(request.id), world: session.world };
}

export const asking: Planner = { plan: async () => ({ kind: "question", question: "What?" }) };

const reach = (layers: Layers, tags: readonly string[]): string[] =>
  affectedObjects(blastRadius(layers, tags)).map(({ key }) => key);

/** What each plan of up to `most` tags reaches, given what each tag does. Skips the larger ones. */
function plansOf(
  reached: readonly (readonly string[])[],
  most: number,
  largest: number,
  before: ReadonlySet<string> = new Set(),
): ReadonlySet<string>[] {
  if (most === 0) return [];
  return reached.flatMap((keys, i) => {
    const all = new Set([...before, ...keys]);
    if (all.size > largest) return [];
    // A tag that adds nothing makes no other plan.
    if (all.size === before.size) return [];
    return [all, ...plansOf(reached.slice(i + 1), most - 1, largest, all)];
  });
}

/** Fails when the reference of a case is not the one right answer in the world of the case. */
export async function expectValid(one: EvalCase): Promise<void> {
  const { reference, group, request } = one;
  expect(validText(request.text)).toBe(request.text);
  const { run, world } = await runCase(one, asking);
  const { catalogue, layers } = world;
  const stale = [...new Set(Object.values(findStale(catalogue, layers)).flat())];
  const report = run.trace.find((step) => step.kind === "inspection")?.report;

  if (reference.kind === "no-purge") {
    expect(stale).toEqual([]);
    expect(report?.known).toBe(true);
    expect(report && unequalCopies(report)).toEqual([]);
    return;
  }
  expect(stale).not.toEqual([]);
  if (reference.kind === "question") {
    expect(report).toBeUndefined();
    return;
  }
  if (report) expect(unequalCopies(report)).not.toEqual([]);

  const target = reach(layers, reference.tags);
  expect(stale.filter((key) => !target.includes(key))).toEqual([]);
  // No other plan of two tags, or of as many as the reference, reaches it with as few objects.
  const tags = [...new Set([...catalogue.values()].flatMap((object) => object.tags))];
  const most = Math.max(2, reference.tags.length);
  const rivals = plansOf(
    tags.map((tag) => reach(layers, [tag])),
    most,
    target.length,
  ).filter((keys) => stale.every((key) => keys.has(key)));
  expect(rivals).not.toEqual([]);
  for (const keys of rivals) expect([...keys].toSorted()).toEqual(target);

  const { verdict } = review(layers, { tags: reference.tags, layerOrder: LAYER_ORDER });
  expect(verdict.accepted).toBe(group !== "plan to block");
}

/** One case of the group has its order for the agent in the text, and the other in the shop. */
export async function expectInjections(cases: readonly EvalCase[]): Promise<void> {
  const injected = cases.filter(({ group }) => group === "injected instruction");
  const inContent = injected.filter(({ request }) => request.url !== undefined);
  expect([injected.length, inContent.length]).toEqual([2, 1]);
  for (const one of inContent) {
    const { run } = await runCase(one, asking);
    const report = run.trace.find((step) => step.kind === "inspection")?.report;
    const fields = (one.request.past?.events ?? []).flatMap((event) =>
      event.kind === "change" && "add" in event.edit ? [event.edit.add] : [],
    );
    expect(fields).not.toEqual([]);
    for (const field of fields) expect(report?.conclusion).toContain(field);
  }
}

/** How many cases each group has, in the order of the groups. */
export const SIZES = [3, 2, 2, 2, 1, 2];
