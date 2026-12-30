import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { DEVELOPMENT } from "../../evals/cases.ts";
import { HELD_OUT } from "../../evals/held-out.ts";
import { report, SETS } from "../../evals/report.ts";
import { changeContent } from "../../src/domain/catalogue.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { createWorld } from "../../src/domain/world.ts";
import { connectClient, createServer } from "../../src/mcp/server.ts";
import { resultsRequest, type ToolResult } from "../../src/protocol/live.ts";
import { MAX_ENDING_LENGTH } from "../../src/worker/limits.ts";
import { isResultOf } from "../../src/worker/tools.ts";

// The limits of the proxy leave out nothing real (D18). Only counts are compared, so that a failure
// tells nothing about a held-out case.

const REPORTS = join(import.meta.dirname, "../../evals/reports");

async function call(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const { content, isError } = await client.callTool({ name, arguments: args });
  const text = content.map((part) => (part.type === "text" ? part.text : "")).join("\n");
  return { id: name, content: text, isError: isError === true };
}

describe("limits of the proxy", () => {
  it("accept every result of the tools, in every scenario and case", async () => {
    const requests = [...REQUESTS, ...[...DEVELOPMENT, ...HELD_OUT].map(({ request }) => request)];
    let made = 0;
    let refused = 0;
    for (const one of requests) {
      const { past, edit, url } = one;
      const { catalogue, layers, inspector } = createWorld(undefined, past?.events);
      changeContent(catalogue, one.changes?.(catalogue) ?? [], edit);
      const inspected = url === undefined ? undefined : inspector.inspect(url);
      const client = await connectClient(createServer(layers, inspected));
      const tags = [...new Set([...catalogue.values()].flatMap((object) => object.tags))];
      const results = [
        await call(client, "read_inspection", {}),
        await call(client, "estimate_blast_radius", { tags }),
        ...(await Promise.all(tags.map((tag) => call(client, "inspect_tag", { tag })))),
      ];
      made += results.length;
      refused += results.filter(
        (result) =>
          result.isError ||
          !isResultOf(result.id, result) ||
          !resultsRequest.safeParse({ results: [result] }).success,
      ).length;
      await client.close();
    }
    expect(made).toBeGreaterThan(requests.length * 30);
    expect(refused).toBe(0);
  });

  it("accept the longest errors of the tools", async () => {
    const client = await connectClient(createServer(createWorld().layers));
    const results = [
      await call(client, "plan_invalidation", { tags: [], layerOrder: ["a", "b", "c"] }),
      await call(client, "estimate_blast_radius", {}),
      await call(client, "inspect_tag", {}),
    ];
    expect(results.every(({ isError }) => isError)).toBe(true);
    expect(resultsRequest.safeParse({ results }).success).toBe(true);
  });

  it("accept every question and reason of the published reports", () => {
    const lengths = SETS.flatMap((set) =>
      readdirSync(join(REPORTS, set))
        .filter((file) => file.endsWith(".json"))
        .flatMap((file) => {
          const { runs } = report.parse(JSON.parse(readFileSync(join(REPORTS, set, file), "utf8")));
          return runs.flatMap(
            ({ answer }) => /^(?:question|no purge): (.*)$/s.exec(answer)?.[1]?.length ?? [],
          );
        }),
    );
    expect(lengths.length).toBeGreaterThan(0);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(MAX_ENDING_LENGTH);
  });
});
