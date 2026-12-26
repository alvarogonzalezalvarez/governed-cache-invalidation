import { fingerprint, LAYER_ORDER, type LayerName, type Layers } from "./layers.ts";
import { DEFAULT_POLICY, type PolicyConfig } from "./policy.ts";
import { review, type Review } from "./review.ts";

/** Proof that a human approved one plan. Only the executor that issued it accepts it. */
export interface Approval {
  readonly tags: readonly string[];
}

export interface LayerResult {
  readonly layer: LayerName;
  readonly status: "purged" | "already-purged" | "failed" | "not-attempted";
  /** Objects removed by this attempt. */
  readonly removed: readonly string[];
}

export interface Execution {
  readonly status: "completed" | "partial-failure" | "outdated";
  readonly layers: readonly LayerResult[];
}

interface Progress {
  readonly done: Set<LayerName>;
  /** What the layers must hold for the next attempt. */
  expected: string;
}

export class Executor {
  readonly #layers: Layers;
  readonly #config: PolicyConfig;
  readonly #approvals = new WeakMap<Approval, Progress>();

  constructor(layers: Layers, config: PolicyConfig = DEFAULT_POLICY) {
    this.#layers = layers;
    this.#config = config;
  }

  /** Refuses a plan that the policy rejects, or one made before the layers changed. */
  approve(shown: Review): Approval {
    if (fingerprint(this.#layers) !== shown.fingerprint) {
      throw new Error("The layers have changed since the plan was made: a new plan is required.");
    }
    if (!review(this.#layers, shown.plan, this.#config).verdict.accepted) {
      throw new Error("The policy rejects this plan: it cannot be approved.");
    }
    const approval: Approval = Object.freeze({ tags: shown.plan.tags });
    this.#approvals.set(approval, { done: new Set(), expected: shown.fingerprint });
    return approval;
  }

  /**
   * Purges the layers in the mandatory order and stops at the first failure. Calling it again
   * retries from there: layers that were already purged are left alone.
   * `failing` simulates a failure of one layer in this attempt.
   */
  execute(approval: Approval, failing?: LayerName): Execution {
    const progress = this.#approvals.get(approval);
    if (!progress) throw new Error("No approval: nothing is executed.");
    const skipped = (status: LayerResult["status"]) => (layer: LayerName) => ({
      layer,
      status,
      removed: [],
    });
    if (fingerprint(this.#layers) !== progress.expected) {
      return { status: "outdated", layers: LAYER_ORDER.map(skipped("not-attempted")) };
    }

    const results: LayerResult[] = [];
    let failed = false;
    for (const layer of LAYER_ORDER) {
      if (progress.done.has(layer)) {
        results.push(skipped("already-purged")(layer));
      } else if (failed || layer === failing) {
        results.push(skipped(failed ? "not-attempted" : "failed")(layer));
        failed = true;
      } else {
        const target = this.#layers[layer];
        const removed = [...new Set(approval.tags.flatMap((tag) => target.keysForTag(tag)))];
        for (const tag of approval.tags) target.purge(tag);
        progress.done.add(layer);
        results.push({ layer, status: "purged", removed: removed.toSorted() });
      }
    }
    progress.expected = fingerprint(this.#layers);
    return { status: failed ? "partial-failure" : "completed", layers: results };
  }
}
