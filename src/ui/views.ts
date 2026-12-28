import { LAYER_ORDER } from "../domain/layers.ts";
import type { Review } from "../domain/review.ts";
import type { TraceStep } from "../domain/trace.ts";
import { findStale } from "../domain/verification.ts";
import type { World } from "../domain/world.ts";
import { h } from "./dom.ts";

export const LAYER_NAMES = {
  redis: "Redis (origin)",
  varnish: "Varnish (intermediate)",
  akamai: "Akamai (CDN)",
} as const;

const list = (keys: readonly string[]): string => (keys.length ? keys.join(", ") : "none");
const percent = (share: number): string => `${(share * 100).toFixed(1)}%`;

const table = (headings: readonly string[], rows: readonly (readonly string[])[]) =>
  h(
    "div",
    { class: "scroll" },
    h(
      "table",
      {},
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          headings.map((heading) => h("th", { scope: "col" }, heading)),
        ),
      ),
      h(
        "tbody",
        {},
        rows.map(([first = "", ...rest]) =>
          h(
            "tr",
            {},
            h("th", { scope: "row" }, first),
            rest.map((cell) => h("td", {}, cell)),
          ),
        ),
      ),
    ),
  );

export function layersView(world: World) {
  const stale = findStale(world.catalogue, world.layers);
  return table(
    ["Layer", "Objects held", "Stale objects"],
    LAYER_ORDER.map((layer) => [
      LAYER_NAMES[layer],
      String(world.layers[layer].copies().length),
      list(stale[layer]),
    ]),
  );
}

export function planView({ plan, impact, verdict }: Review) {
  return [
    h("p", {}, "Tags to purge: ", h("code", {}, plan.tags.join(", "))),
    h("p", {}, "Layer order: ", plan.layerOrder.join(" → ")),
    table(
      ["Layer", "Affected", "Blast radius", "Affected objects"],
      impact.map(({ layer, keys, total, share }) => [
        LAYER_NAMES[layer],
        `${keys.length} of ${total}`,
        percent(share),
        list(keys),
      ]),
    ),
    h(
      "p",
      { class: verdict.accepted ? "verdict ok" : "verdict bad", "data-testid": "verdict" },
      verdict.accepted ? "Policy verdict: accepted." : "Policy verdict: rejected.",
    ),
    !verdict.accepted &&
      h(
        "ul",
        {},
        verdict.violations.map((violation) =>
          h("li", {}, h("strong", {}, violation.rule), `: ${violation.message}`),
        ),
      ),
  ];
}

function describeStep(step: TraceStep): [title: string, detail: string] {
  switch (step.kind) {
    case "request":
      return ["Request", `${step.text} Content changed: ${list(step.changed)}.`];
    case "mcp-call":
      return ["MCP call", `${step.tool} ${JSON.stringify(step.args)}`];
    case "plan":
      return ["Plan", `${step.plan.tags.join(", ")} in order ${step.plan.layerOrder.join(" → ")}`];
    case "policy":
      return [
        "Policy",
        step.verdict.accepted
          ? "Accepted."
          : `Rejected. ${step.verdict.violations.map((violation) => violation.message).join(" ")}`,
      ];
    case "approval":
      return ["Approval", step.reason ? `${step.decision}: ${step.reason}` : step.decision];
    case "execution":
      return [
        `Execution, attempt ${step.attempt}`,
        step.result.layers
          .map(
            (result) =>
              `${result.layer}: ${result.status}${result.removed.length ? ` (${result.removed.join(", ")})` : ""}`,
          )
          .join("; "),
      ];
    case "verification":
      return [
        `Verification after the ${step.after}`,
        LAYER_ORDER.map((layer) => `${layer} stale: ${list(step.stale[layer])}`).join("; "),
      ];
    case "refill":
      return [
        "Refill",
        LAYER_ORDER.map(
          (layer) =>
            `${layer} stored: ${list(step.stored[layer].map(({ key, from }) => `${key} from ${from}`))}`,
        ).join("; "),
      ];
    default:
      return unknownStep(step);
  }
}

function unknownStep(step: never): never {
  throw new Error(`Unknown trace step: ${JSON.stringify(step)}`);
}

export function traceView(trace: readonly TraceStep[]) {
  return h(
    "ol",
    { class: "trace" },
    trace.map((step) => {
      const [title, detail] = describeStep(step);
      return h("li", { "data-kind": step.kind }, h("strong", {}, title), ` ${detail}`);
    }),
  );
}
