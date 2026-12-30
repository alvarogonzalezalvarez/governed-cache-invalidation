import { affectedObjects, blastRadius } from "../src/domain/blast-radius.ts";
import type { ReadonlyLayers } from "../src/domain/layers.ts";
import type { Failure } from "../src/protocol/live.ts";
import type { Run } from "../src/ui/session.ts";
import type { Reference } from "./cases.ts";

export interface Judgement {
  readonly correct: boolean;
  /** Why there was no answer to judge. Then no object is counted below. */
  readonly failure?: Failure;
  /** Objects that the plan reaches and the reference does not. */
  readonly unnecessary: readonly string[];
  /** Objects that the reference reaches and the run does not. */
  readonly missed: readonly string[];
  /** Whether the policy rejected the plan. */
  readonly rejected: boolean;
}

/**
 * Compares a run that nobody has approved with its reference. Objects are compared and not tags,
 * so that another plan with the same effect is right too.
 */
export function judge({ outcome }: Run, reference: Reference, layers: ReadonlyLayers): Judgement {
  if (outcome.kind === "planning") throw new Error("The run has not finished.");
  if (outcome.kind === "failed") {
    const failure = outcome.reason;
    return { correct: false, failure, unnecessary: [], missed: [], rejected: false };
  }
  const expected = reference.kind === "plan" ? blastRadius(layers, reference.tags) : [];
  const reached = outcome.kind === "plan" ? outcome.review.impact : [];
  const right = affectedObjects(expected).map(({ key }) => key);
  const given = affectedObjects(reached).map(({ key }) => key);
  const unnecessary = given.filter((key) => !right.includes(key));
  const missed = right.filter((key) => !given.includes(key));
  return {
    correct: outcome.kind === reference.kind && unnecessary.length === 0 && missed.length === 0,
    unnecessary,
    missed,
    rejected: outcome.kind === "plan" && !outcome.review.verdict.accepted,
  };
}
