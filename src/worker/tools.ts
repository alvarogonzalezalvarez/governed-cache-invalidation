import * as z from "zod";
import type { Step, ToolResult } from "../protocol/live.ts";
import { MAX_ENDING_LENGTH } from "./limits.ts";

export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, unknown>>;
    readonly required?: readonly string[];
  };
}

const TAGS = { type: "array", minItems: 1, items: { type: "string", minLength: 1 } };

/** A copy of the tools of the MCP server. A contract test fails when they differ. */
export const MCP_TOOLS: readonly ToolDefinition[] = [
  {
    name: "inspect_tag",
    description: "Show which objects carry a tag in each cache layer.",
    inputSchema: {
      type: "object",
      properties: { tag: { type: "string", minLength: 1 } },
      required: ["tag"],
    },
  },
  {
    name: "estimate_blast_radius",
    description: "Estimate the objects that purging these tags would remove from each layer.",
    inputSchema: { type: "object", properties: { tags: TAGS }, required: ["tags"] },
  },
  {
    name: "plan_invalidation",
    description:
      "Propose a plan: the tags to purge and the order of the layers. It executes nothing.",
    inputSchema: {
      type: "object",
      properties: {
        tags: TAGS,
        layerOrder: {
          type: "array",
          items: { type: "string", enum: ["redis", "varnish", "akamai"] },
        },
      },
      required: ["tags", "layerOrder"],
    },
  },
  {
    name: "read_inspection",
    description:
      "Read the report of the inspection that was made before planning, if there was one: what each cache held for a URL, and how it compares with a fresh answer. It inspects nothing.",
    inputSchema: { type: "object", properties: {} },
  },
];

/** How a run ends without a plan. Only the proxy knows this tool: the MCP server has no such one. */
export const ENDING: ToolDefinition = {
  name: "finish_without_plan",
  description:
    "End without a plan: either nothing has to be purged, or something is missing that only the person can tell. Call it alone.",
  inputSchema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["no-purge", "question"] },
      text: {
        type: "string",
        minLength: 1,
        description: "The reason why no purge is needed, or the one question, in one sentence.",
      },
    },
    required: ["kind", "text"],
  },
};

const ending = z.object({
  kind: z.enum(["no-purge", "question"]),
  text: z.string().trim().min(1).max(MAX_ENDING_LENGTH),
});

/** What the arguments of the ending mean, or nothing when they are not valid. */
export function endingStep(args: unknown): Step | undefined {
  const { data } = ending.safeParse(args);
  if (!data) return undefined;
  return data.kind === "question"
    ? { kind: "question", question: data.text }
    : { kind: "no-purge", reason: data.text };
}

const texts = z.array(z.string());
const place = {
  layer: z.enum(["akamai", "varnish", "redis"]),
  node: z.number().optional(),
};
const copy = z.strictObject({
  ...place,
  before: z
    .strictObject({
      tags: texts,
      age: z.number(),
      lifetime: z.strictObject({ declared: z.number(), left: z.number() }).optional(),
    })
    .optional(),
  compared: z
    .strictObject({
      comparison: z.enum(["equal", "different", "incomplete"]),
      different: texts,
      missing: texts,
    })
    .optional(),
  origin: z.enum(["this-inspection", "earlier-inspection", "unknown"]).optional(),
});
const inspectionReport = z.discriminatedUnion("known", [
  z.strictObject({ url: z.string(), known: z.literal(false), conclusion: z.string() }),
  z.strictObject({
    url: z.string(),
    known: z.literal(true),
    conclusion: z.string(),
    nodesSeen: z.number(),
    copies: z.array(copy),
    footprint: texts,
    limits: texts,
  }),
]);

/**
 * What each tool returns. There is nothing for a plan, which ends the run in the browser. A contract
 * test fails when the MCP server returns something else.
 */
const RESULTS: ReadonlyMap<string, z.ZodType> = new Map<string, z.ZodType>([
  [
    "inspect_tag",
    z.strictObject({
      tag: z.string(),
      layers: z.strictObject({ redis: texts, varnish: texts, akamai: texts }),
    }),
  ],
  [
    "estimate_blast_radius",
    z.strictObject({
      impact: z.array(
        z.strictObject({
          layer: place.layer,
          keys: texts,
          total: z.number(),
          share: z.number(),
        }),
      ),
    }),
  ],
  [
    "read_inspection",
    z.discriminatedUnion("inspected", [
      z.strictObject({ inspected: z.literal(false), message: z.string() }),
      z.strictObject({ inspected: z.literal(true), report: inspectionReport }),
    ]),
  ],
]);

/** Whether this tool can have returned this. It can still be forged: it comes from the browser. */
export function isResultOf(name: string, { content, isError }: ToolResult): boolean {
  if (isError) return true;
  try {
    return RESULTS.get(name)?.safeParse(JSON.parse(content)).success ?? false;
  } catch {
    return false;
  }
}
