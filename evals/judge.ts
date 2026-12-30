import { affectedObjects } from "../src/domain/blast-radius.ts";
import { LAYER_ORDER, type Layers } from "../src/domain/layers.ts";
import type { Rule } from "../src/domain/policy.ts";
import { review, type Review } from "../src/domain/review.ts";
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
  /** The rules of the policy that the plan breaks. It is accepted when there are none. */
  readonly broken: readonly Rule[];
}

const keysOf = (reviewed?: Review): string[] =>
  affectedObjects(reviewed?.impact ?? []).map(({ key }) => key);

const brokenBy = (reviewed?: Review): Rule[] =>
  [...new Set(reviewed?.verdict.violations.map(({ rule }) => rule))].toSorted();

/**
 * Compares a run that nobody has approved with its reference: the objects that it reaches and what
 * the policy decides. Tags are not compared, so another plan with the same effect is right too.
 */
export function judge({ outcome }: Run, reference: Reference, layers: Layers): Judgement {
  if (outcome.kind === "planning") throw new Error("The run has not finished.");
  if (outcome.kind === "failed") {
    return { correct: false, failure: outcome.reason, unnecessary: [], missed: [], broken: [] };
  }
  const expected =
    reference.kind === "plan"
      ? review(layers, { tags: reference.tags, layerOrder: LAYER_ORDER })
      : undefined;
  const given = outcome.kind === "plan" ? outcome.review : undefined;
  const right = keysOf(expected);
  const reached = keysOf(given);
  const unnecessary = reached.filter((key) => !right.includes(key));
  const missed = right.filter((key) => !reached.includes(key));
  const broken = brokenBy(given);
  return {
    correct:
      outcome.kind === reference.kind &&
      unnecessary.length + missed.length === 0 &&
      broken.join() === brokenBy(expected).join(),
    unnecessary,
    missed,
    broken,
  };
}
