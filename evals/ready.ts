import * as z from "zod";
import { missedThresholds, type Report, type Versions } from "./report.ts";
import { hashOf, type Limits, type Settings } from "./versions.ts";

/**
 * `evals/ready.json`: the claim that the evals allow the live model. It turns nothing on: the author
 * does that with the kill switch (D8 of plan-with-live-model).
 */
export const ready = z.strictObject({
  /** The name of the held-out report, without its extension. */
  report: z.string(),
  /** The hash of the model, effort, instructions, tool definitions and time limit. */
  hash: z.string(),
  /** The limits in force when the report was made. It does not have them, so they are here. */
  limits: z.strictObject({
    callsPerRun: z.number(),
    inputTokens: z.number(),
    countedTokens: z.number(),
    outputTokens: z.number(),
  }),
  /** The settings of the request to the provider when the report was made, for the same reason. */
  settings: z.strictObject({
    thinking: z.looseObject({ type: z.string() }),
    toolChoice: z.looseObject({ type: z.string() }),
    strictTools: z.boolean(),
  }),
});
export type Ready = z.infer<typeof ready>;

export interface Evidence {
  /** The last held-out report and its name. An older one decides nothing. */
  readonly last: { readonly name: string; readonly report: Report };
  /** What would be deployed. */
  readonly versions: Versions;
  readonly limits: Limits;
  readonly settings: Settings;
  /** The version of each held-out case, by its id. */
  readonly cases: Readonly<Record<string, string>>;
}

/** Why the live model is not ready, in words. None means that the claim holds. */
export function contradictions(
  claim: Ready,
  { last, versions, limits, settings, cases }: Evidence,
): string[] {
  const { name, report } = last;
  const ids = new Set([...Object.keys(cases), ...Object.keys(report.cases)]);
  const changed = [...ids].filter((id) => cases[id] !== report.cases[id]);
  const moved = (["callsPerRun", "inputTokens", "countedTokens", "outputTokens"] as const).filter(
    (limit) => claim.limits[limit] !== limits[limit],
  );
  const altered = (["thinking", "toolChoice", "strictTools"] as const).filter(
    (setting) => JSON.stringify(claim.settings[setting]) !== JSON.stringify(settings[setting]),
  );
  return [
    ...(claim.report === name ? [] : [`The last held-out report is ${name}.`]),
    ...(report.set === "held-out" ? [] : ["The report is not of the held-out cases."]),
    ...(claim.hash === hashOf(versions) ? [] : ["The hash is not that of the current versions."]),
    ...(hashOf(report.versions) === hashOf(versions)
      ? []
      : ["The report is of other versions than the current ones."]),
    ...(moved.length === 0 ? [] : [`Limits that changed: ${moved.join(", ")}.`]),
    ...(altered.length === 0 ? [] : [`Settings that changed: ${altered.join(", ")}.`]),
    ...(changed.length === 0 ? [] : [`Cases that differ from the report: ${changed.join(", ")}.`]),
    ...missedThresholds(report),
  ];
}
