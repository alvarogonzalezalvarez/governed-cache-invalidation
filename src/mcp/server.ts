import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";
import * as z from "zod";
import { blastRadius } from "../domain/blast-radius.ts";
import { LAYER_ORDER } from "../domain/layers.ts";
import type { World } from "../domain/world.ts";

// Zod probes for `eval` to compile schemas, which a strict Content-Security-Policy reports.
z.config({ jitless: true });

export type ToolCallListener = (tool: string, args: Readonly<Record<string, unknown>>) => void;

const tag = z.string().min(1);
const tags = z.array(tag).min(1);

const reply = (value: Record<string, unknown>) => ({
  content: [{ type: "text" as const, text: JSON.stringify(value) }],
  structuredContent: value,
});

/** The agent's whole tool surface. Every tool reads; none changes a layer or the catalogue. */
export function createServer(world: World, onCall: ToolCallListener = () => {}): McpServer {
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
      onCall("inspect_tag", args);
      const layers = Object.fromEntries(
        LAYER_ORDER.map((name) => [name, world.layers[name].keysForTag(args.tag)]),
      );
      return reply({ tag: args.tag, layers });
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
      onCall("estimate_blast_radius", args);
      return reply({ impact: blastRadius(world.layers, args.tags) });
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
      onCall("plan_invalidation", args);
      return reply({
        tags: [...new Set(args.tags)],
        layerOrder: args.layerOrder,
        impact: blastRadius(world.layers, args.tags),
      });
    },
  );

  return server;
}

/** Connects a client to the server in memory. The client is all that the agent receives. */
export async function connectClient(server: McpServer): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "cache-planner", version: "1.0.0" });
  await server.connect(serverSide);
  await client.connect(clientSide);
  return client;
}
