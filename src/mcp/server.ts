import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";
import * as z from "zod";
import { blastRadius } from "../domain/blast-radius.ts";
import type { InspectionReport } from "../domain/inspection.ts";
import { LAYER_ORDER, type ReadonlyLayers } from "../domain/layers.ts";

export type ToolCallListener = (tool: string, args: Readonly<Record<string, unknown>>) => void;

const toolCall = z.object({
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()).optional(),
});

const tag = z.string().min(1);
const tags = z.array(tag).min(1);

const reply = (value: Record<string, unknown>) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
  structuredContent: value,
});

/**
 * The agent's whole tool surface. Every tool reads; none changes a layer or the catalogue.
 * `inspection` is the finished report of this run, if the application made one.
 */
export function createServer(layers: ReadonlyLayers, inspection?: InspectionReport): McpServer {
  const server = new McpServer({ name: "cache-governance", version: "1.0.0" });
  const readOnly = { readOnlyHint: true };

  server.registerTool(
    "inspect_tag",
    {
      description: "Show which objects carry a tag in each cache layer.",
      inputSchema: z.object({ tag }),
      annotations: readOnly,
    },
    (args) => {
      const keys = Object.fromEntries(
        LAYER_ORDER.map((name) => [name, layers[name].keysForTag(args.tag)]),
      );
      return reply({ tag: args.tag, layers: keys });
    },
  );

  server.registerTool(
    "estimate_blast_radius",
    {
      description: "Estimate the objects that purging these tags would remove from each layer.",
      inputSchema: z.object({ tags }),
      annotations: readOnly,
    },
    (args) => {
      return reply({ impact: blastRadius(layers, args.tags) });
    },
  );

  server.registerTool(
    "plan_invalidation",
    {
      description:
        "Propose a plan: the tags to purge and the order of the layers. It executes nothing.",
      inputSchema: z.object({ tags, layerOrder: z.array(z.enum(LAYER_ORDER)) }),
      annotations: readOnly,
    },
    (args) => {
      return reply({
        tags: [...new Set(args.tags)],
        layerOrder: args.layerOrder,
        impact: blastRadius(layers, args.tags),
      });
    },
  );

  server.registerTool(
    "read_inspection",
    {
      description:
        "Read the report of the inspection that was made before planning, if there was one: what each cache held for a URL, and how it compares with a fresh answer. It inspects nothing.",
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    () => {
      return reply(
        inspection
          ? // A copy: the transport is in memory, so the agent could alter the report of the run.
            { inspected: true, report: structuredClone(inspection) }
          : { inspected: false, message: "The request names no URL, so nothing was inspected." },
      );
    },
  );

  return server;
}

/** Connects a client to the server in memory. The client is all that the agent receives. */
export async function connectClient(
  server: McpServer,
  onCall: ToolCallListener = () => {},
): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "cache-planner", version: "1.0.0" });
  await server.connect(serverSide);
  // Recording at the transport also covers the calls that the server refuses.
  const send = clientSide.send.bind(clientSide);
  clientSide.send = (message, options) => {
    if ("method" in message && message.method === "tools/call") {
      const call = toolCall.safeParse(message.params);
      if (call.success) onCall(call.data.name, call.data.arguments ?? {});
    }
    return send(message, options);
  };
  await client.connect(clientSide);
  return client;
}
