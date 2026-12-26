import { describe, expect, it } from "vitest";
import { createFakePlanner } from "../../src/agent/fake-planner.ts";
import { fingerprint } from "../../src/domain/layers.ts";
import { createWorld } from "../../src/domain/world.ts";
import { connectClient, createServer } from "../../src/mcp/server.ts";

async function setup() {
  const world = createWorld();
  const calls: string[] = [];
  const client = await connectClient(createServer(world.layers), (tool) => calls.push(tool));
  return { world, client, calls };
}

const allTags = [
  ...new Set([...createWorld().catalogue.values()].flatMap((object) => object.tags)),
];

describe("tool surface", () => {
  it("offers the three read and plan tools and no execution tool", async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).toSorted()).toEqual([
      "estimate_blast_radius",
      "inspect_tag",
      "plan_invalidation",
    ]);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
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

describe("fake planner", () => {
  it("plans through the MCP client, in the same way every time", async () => {
    const { client, calls } = await setup();
    const request = { id: "price-101", text: "The price of product 101 changed." };
    const plan = await createFakePlanner().plan(request, client);
    expect(plan).toEqual({ tags: ["product:101"], layerOrder: ["redis", "varnish", "akamai"] });
    expect(calls).toEqual(["inspect_tag", "estimate_blast_radius", "plan_invalidation"]);
  });
});
