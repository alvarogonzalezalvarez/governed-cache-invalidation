import type { LayerImpact } from "./blast-radius.ts";
import type { Execution } from "./executor.ts";
import type { InspectionReport } from "./inspection.ts";
import type { Plan, Verdict } from "./policy.ts";
import type { Refill } from "./refill.ts";
import type { StaleObjects } from "./verification.ts";

export type TraceStep =
  | {
      readonly kind: "request";
      readonly id: string;
      readonly text: string;
      readonly changed: readonly string[];
    }
  | {
      readonly kind: "inspection";
      readonly moment: "before-plan" | "after-refill";
      readonly report: InspectionReport;
    }
  | {
      readonly kind: "mcp-call";
      readonly tool: string;
      readonly args: Readonly<Record<string, unknown>>;
    }
  | { readonly kind: "plan"; readonly plan: Plan }
  | {
      readonly kind: "no-purge";
      readonly reason: string;
      /** The copies that the inspection found different or incomplete. */
      readonly contradictedBy: readonly string[];
    }
  | { readonly kind: "question"; readonly question: string }
  | { readonly kind: "policy"; readonly verdict: Verdict; readonly impact: readonly LayerImpact[] }
  | {
      readonly kind: "approval";
      readonly decision: "approved" | "rejected" | "refused";
      readonly reason?: string;
    }
  | { readonly kind: "execution"; readonly attempt: number; readonly result: Execution }
  | {
      readonly kind: "verification";
      /** What the layers had just been through. */
      readonly after: "purge" | "refill";
      readonly stale: StaleObjects;
    }
  | { readonly kind: "refill"; readonly stored: Refill };
