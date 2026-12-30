import type { Client } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { fingerprint } from "../../src/domain/layers.ts";
import { createWorld } from "../../src/domain/world.ts";
import { connectClient, createServer } from "../../src/mcp/server.ts";
import { Session } from "../../src/ui/session.ts";
import { ENDING, MCP_TOOLS } from "../../src/worker/tools.ts";

async function setup() {
  const world = createWorld();
  const calls: string[] = [];
  const client = await connectClient(createServer(world.layers), (tool) => calls.push(tool));
  return { world, client, calls };
}

const allTags = [
  ...new Set([...createWorld().catalogue.values()].flatMap((object) => object.tags)),
];

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

describe("tool surface", () => {
  it("offers the four read and plan tools and no execution tool", async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).toSorted()).toEqual([
      "estimate_blast_radius",
      "inspect_tag",
      "plan_invalidation",
      "read_inspection",
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
  });

  it("is the one that the proxy describes to the model, which adds only the ending", async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    const served = tools.map(({ name, description, inputSchema }) => {
      const { $schema, ...schema } = inputSchema;
      expect($schema).toBeDefined();
      return { name, description, inputSchema: schema };
    });
    expect(MCP_TOOLS.toSorted(byName)).toEqual(served.toSorted(byName));
    expect(served.map(({ name }) => name)).not.toContain(ENDING.name);
  });
});

describe("call record", () => {
  it("includes the calls that the server refuses", async () => {
    const { client, calls } = await setup();
    const attempts = [
      { name: "purge_tag", arguments: { tag: "product:101" } },
      { name: "plan_invalidation", arguments: { tags: [], layerOrder: [] } },
    ];
    for (const attempt of attempts) await client.callTool(attempt).catch(() => {});
    expect(calls).toEqual(["purge_tag", "plan_invalidation"]);
  });
});

describe("verification of an answer without a purge", () => {
  it("is not in any tool, before the answer or after it", async () => {
    const seen: string[] = [];
    const clients: Client[] = [];
    const ask = async (client: Client): Promise<void> => {
      const { tools } = await client.listTools();
      const args = { tag: "price:es", tags: ["price:es"], layerOrder: ["redis"] };
      for (const { name } of tools) {
        seen.push(JSON.stringify(await client.callTool({ name, arguments: args })));
      }
    };
    const session = new Session({
      plan: async (_, client) => {
        clients.push(client);
        await ask(client);
        return { kind: "no-purge", reason: "All is well." };
      },
    });
    const run = await session.start("price-101");
    expect(run.status).toBe("contradicted");
    expect(seen).toHaveLength(4);
    for (const result of seen) expect(result).not.toMatch(/stale|verif|contradict/i);
    // The verification ran with the client already closed.
    const late = clients.map((client) => client.callTool({ name: "read_inspection" }));
    await expect(Promise.all(late)).rejects.toThrow();
  });
});

describe("planning does not mutate", () => {
  it.each([...allTags.map((tag) => [tag]), allTags])(
    "leaves every layer as it was: %s",
    async (...tags) => {
      const { world, client } = await setup();
      const layers = fingerprint(world.layers);
      const catalogue = JSON.stringify([...world.catalogue.values()]);

      for (const tag of tags) await client.callTool({ name: "inspect_tag", arguments: { tag } });
      await client.callTool({ name: "estimate_blast_radius", arguments: { tags } });
      const plan = await client.callTool({
        name: "plan_invalidation",
        arguments: { tags, layerOrder: ["redis", "varnish", "akamai"] },
      });

      expect(plan.isError).toBeFalsy();
      expect(fingerprint(world.layers)).toBe(layers);
      expect(JSON.stringify([...world.catalogue.values()])).toBe(catalogue);
    },
  );
});

describe("reading the inspection", () => {
  const url = "/es/product/108";

  it("returns the report that the application made, and mutates nothing", async () => {
    const world = createWorld();
    const report = world.inspector.inspect(url);
    const client = await connectClient(createServer(world.layers, report));
    // Ids included: a copy stored again would have a new one.
    const held = () =>
      JSON.stringify([
        world.layers.akamai.contents(),
        ...world.layers.varnish.nodes.map((node) => node.contents()),
        world.layers.redis.contents(),
      ]);
    const before = held();
    for (let i = 0; i < 3; i += 1) {
      const result = await client.callTool({ name: "read_inspection", arguments: {} });
      expect(result.structuredContent).toEqual({ inspected: true, report });
    }
    expect(held()).toBe(before);
  });

  it("says that there is none, and does not start one", async () => {
    const { world, client } = await setup();
    const layers = fingerprint(world.layers);
    const result = await client.callTool({ name: "read_inspection", arguments: { url } });
    expect(result.structuredContent).toMatchObject({ inspected: false });
    expect(result.structuredContent).not.toHaveProperty("report");
    expect(fingerprint(world.layers)).toBe(layers);
  });
});

describe("fake planner", () => {
  it("plans through the MCP client, in the same way every time", async () => {
    const { client, calls } = await setup();
    const request = { id: "price-101", text: "The price of product 101 changed." };
    const answer = await createFakePlanner().plan(request, client);
    const plan = answer.kind === "plan" ? answer.plan : answer;
    expect(plan).toEqual({ tags: ["product:101"], layerOrder: ["redis", "varnish", "akamai"] });
    expect(calls).toEqual(["inspect_tag", "estimate_blast_radius", "plan_invalidation"]);
  });
});
