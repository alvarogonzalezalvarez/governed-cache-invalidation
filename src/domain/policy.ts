import type { LayerImpact } from "./blast-radius.ts";
import { LAYER_ORDER } from "./layers.ts";

export interface PolicyConfig {
  readonly protectedTags: readonly string[];
  /** Largest share of the objects of any one layer that a plan may purge. */
  readonly maxBlastRadius: number;
  readonly maxTags: number;
}

export const DEFAULT_POLICY: PolicyConfig = {
  protectedTags: ["layout:global", "page:checkout"],
  maxBlastRadius: 0.25,
  maxTags: 5,
};

export interface Plan {
  readonly tags: readonly string[];
  readonly layerOrder: readonly string[];
}

export type Rule = "protected-tag" | "blast-radius" | "tag-cardinality" | "layer-order";

export interface Violation {
  readonly rule: Rule;
  /** The offending tag or value. */
  readonly value: string;
  readonly message: string;
}

export interface Verdict {
  readonly accepted: boolean;
  readonly violations: readonly Violation[];
}

const percent = (share: number): string => `${(share * 100).toFixed(1)}%`;

export function evaluate(
  plan: Plan,
  impact: readonly LayerImpact[],
  config: PolicyConfig = DEFAULT_POLICY,
): Verdict {
  const violations: Violation[] = [];
  const reject = (rule: Rule, value: string, message: string): void => {
    violations.push({ rule, value, message });
  };
  const tags = [...new Set(plan.tags)];

  for (const tag of tags) {
    if (config.protectedTags.includes(tag)) {
      reject("protected-tag", tag, `The tag ${tag} is protected.`);
    }
  }
  for (const { layer, share } of impact) {
    if (share > config.maxBlastRadius) {
      const value = `${layer} ${percent(share)}`;
      reject(
        "blast-radius",
        value,
        `The blast radius in ${layer} is ${percent(share)}, over the maximum of ${percent(config.maxBlastRadius)}.`,
      );
    }
  }
  if (tags.length > config.maxTags) {
    reject(
      "tag-cardinality",
      String(tags.length),
      `The plan has ${tags.length} tags, over the maximum of ${config.maxTags}.`,
    );
  }
  const order = plan.layerOrder.join(" → ");
  if (order !== LAYER_ORDER.join(" → ")) {
    reject(
      "layer-order",
      order,
      `The order ${order || "(none)"} could re-cache stale content; it must be ${LAYER_ORDER.join(" → ")}.`,
    );
  }

  return { accepted: violations.length === 0, violations };
}
