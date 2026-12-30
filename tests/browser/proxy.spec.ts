import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { reply, type Step } from "../../src/protocol/live.ts";

// The proxy in the Workers runtime, with its real Durable Objects and the scripted model.

const start = async (request: APIRequestContext, text: string) =>
  reply.parse(await (await request.post("/api/runs", { data: { text } })).json());

/** What each tool of the scripted model returns. */
const CONTENT: Readonly<Record<string, object>> = {
  inspect_tag: { tag: "product:101", layers: { redis: [], varnish: [], akamai: [] } },
  read_inspection: { inspected: false, message: "Nothing was inspected." },
};
const resultsOf = (step: Step) =>
  step.kind === "tools"
    ? step.calls.map(({ id, name }) => ({
        id,
        content: JSON.stringify(CONTENT[name]),
        isError: false,
      }))
    : [];

test("20 runs at once share a budget for one call: exactly one is sent", async ({ request }) => {
  const text = `Product 101 [budget one-${randomUUID()}]`;
  const all = await Promise.all(Array.from({ length: 20 }, () => start(request, text)));
  expect(all.filter(({ usage }) => usage.calls === 1)).toHaveLength(1);
  const refused = all.filter(({ step }) => step.kind === "failed" && step.reason === "daily-cap");
  expect(refused).toHaveLength(19);
});

test("the same results sent twice at once make one call", async ({ request }) => {
  const { run, step } = await start(request, "Product 101");
  const send = () =>
    request.post(`/api/runs/${run}/results`, { data: { results: resultsOf(step) } });
  const answers = await Promise.all([send(), send()]);
  expect(answers.map((answer) => answer.status()).toSorted((a, b) => a - b)).toEqual([200, 409]);
});

test("a run keeps its conversation between requests, up to 4 calls", async ({ request }) => {
  let { run, step, usage } = await start(request, "[loop]");
  while (step.kind === "tools") {
    const data = { results: resultsOf(step) };
    const answer = await request.post(`/api/runs/${run}/results`, { data });
    ({ run, step, usage } = reply.parse(await answer.json()));
  }
  expect(step).toEqual({ kind: "failed", reason: "too-many-steps" });
  expect(usage).toEqual({ calls: 4, input: 12_000, output: 800, cost: 1600, unknown: 0 });
});

test("an id that the proxy did not give is rejected", async ({ request }) => {
  for (const id of ["0".repeat(64), "abc"]) {
    const data = { results: [{ id: "1", content: "{}", isError: false }] };
    expect((await request.post(`/api/runs/${id}/results`, { data })).status()).toBe(409);
  }
});
