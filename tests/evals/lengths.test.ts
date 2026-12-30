import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "@modelcontextprotocol/client";
import { describe, expect, it } from "vitest";
import { DEVELOPMENT } from "../../evals/cases.ts";
import { HELD_OUT } from "../../evals/held-out.ts";
import { report, SETS } from "../../evals/report.ts";
import { createLivePlanner } from "../../src/agent/live-planner.ts";
import { changeContent } from "../../src/domain/catalogue.ts";
import { LAYER_ORDER } from "../../src/domain/layers.ts";
import { REQUESTS } from "../../src/domain/requests.ts";
import { createWorld } from "../../src/domain/world.ts";
import { connectClient, createServer } from "../../src/mcp/server.ts";
import { resultsRequest, type ToolResult } from "../../src/protocol/live.ts";
import { Session } from "../../src/ui/session.ts";
import { MAX_ARGUMENTS_LENGTH, MAX_ENDING_LENGTH } from "../../src/worker/limits.ts";
import { isResultOf } from "../../src/worker/tools.ts";
import { throughProxy } from "../unit/live-doubles.ts";
import { provider, proxyOf, TOKENS } from "../unit/proxy-doubles.ts";

// The limits of the proxy leave out nothing real (D18). Only counts are compared, so that a failure
// tells nothing about a held-out case.

const REPORTS = join(import.meta.dirname, "../../evals/reports");

/** What the planner answered in each run of a report. */
const answersOf = (set: string, file: string): string[] =>
  report
    .parse(JSON.parse(readFileSync(join(REPORTS, set, file), "utf8")))
    .runs.map(({ answer }) => answer);
const answers = (): string[] =>
  SETS.flatMap((set) =>
    readdirSync(join(REPORTS, set))
      .filter((file) => file.endsWith(".json"))
      .flatMap((file) => answersOf(set, file)),
  );

/** The arguments of the plan in an answer of a report. */
function planIn(answer: string) {
  const [, tags, order] = /^plan: (.*) \((.*)\)$/.exec(answer) ?? [];
  return tags && order ? { tags: tags.split(", "), layerOrder: order.split(", ") } : undefined;
}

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
    const lengths = answers().flatMap(
      (answer) => /^(?:question|no purge): (.*)$/s.exec(answer)?.[1]?.length ?? [],
    );
    expect(lengths.length).toBeGreaterThan(0);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(MAX_ENDING_LENGTH);
  });

  it("accept every plan of the published reports, and one with every tag of the shop", () => {
    const lengths = answers().flatMap((answer) => {
      const plan = planIn(answer);
      return plan ? JSON.stringify(plan).length : [];
    });
    expect(lengths.length).toBeGreaterThan(0);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(MAX_ARGUMENTS_LENGTH);
    const objects = [...createWorld().catalogue.values()];
    const tags = [...new Set(objects.flatMap((object) => object.tags))];
    expect(JSON.stringify({ tags, layerOrder: LAYER_ORDER }).length).toBeLessThanOrEqual(
      MAX_ARGUMENTS_LENGTH,
    );
  });

  it("let the plan of 25 tags of the first development report reach the policy", async () => {
    const plans = answersOf("development", "2026-12-30T145303.297Z.json").map(planIn);
    const plan = plans.find((one) => one?.tags.length === 25);
    if (!plan) throw new Error("The report has no plan of 25 tags.");
    const { double } = provider({
      kind: "tools",
      tokens: TOKENS,
      raw: [],
      calls: [{ id: "1", name: "plan_invalidation", arguments: { ...plan } }],
    });
    const planner = createLivePlanner(throughProxy(proxyOf(double).options));
    const session = new Session(undefined, { planner, limit: 30_000 });
    const run = await session.start("vat-change", "The VAT rate changed");
    expect(run.status).toBe("blocked");
    expect(run.outcome).toMatchObject({ kind: "plan", review: { plan } });
    expect(run.trace.at(-1)).toMatchObject({ kind: "policy", verdict: { accepted: false } });
  });
});
