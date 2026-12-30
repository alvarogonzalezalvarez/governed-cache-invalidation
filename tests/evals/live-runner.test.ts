import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEVELOPMENT, plan, QUESTION, shows, type EvalCase } from "../../evals/cases.ts";
import { evaluate, loadCases, type EvalOptions } from "../../evals/command.ts";
import { interval, missedThresholds, report, type RunRecord } from "../../evals/report.ts";
import { currentVersions, hashOf } from "../../evals/versions.ts";
import type { SessionClock } from "../../src/ui/session.ts";
import { ProviderFailure } from "../../src/worker/provider-failure.ts";
import type { Provider } from "../../src/worker/provider.ts";
import { scripted } from "../worker/scripted.ts";

/** A case that the scripted model gets right, unless its text tells it to do something else. */
const about = (product: number, order = ""): EvalCase => ({
  group: "clear change",
  request: {
    id: `product-${product}`,
    text: `Product ${product} has a new price. ${order}`,
    changes: () => shows(product),
  },
  reference: plan(`product:${product}`),
  why: "One product changed.",
});
const twelve = (first: number, order = ""): EvalCase[] =>
  Array.from({ length: 12 }, (_, i) => about(first + i, i === 0 ? order : ""));

const VERSIONS = currentVersions();
const CHANGED = { ...VERSIONS, model: "another-model" };

let reports = "";
const count = vi.fn<Provider["count"]>((...args) => scripted.count(...args));
const call = vi.fn<Provider["call"]>((...args) => scripted.call(...args));
const log = vi.spyOn(console, "error");
beforeEach(async () => {
  reports = await mkdtemp(join(tmpdir(), "evals-"));
  log.mockReset();
});
afterEach(async () => {
  await rm(reports, { recursive: true });
});

const run = (options: Partial<EvalOptions> & Pick<EvalOptions, "cases">) =>
  evaluate({
    set: "development",
    provider: { count, call },
    reports,
    print: () => {},
    ...options,
  });
const held = (options: Partial<EvalOptions> & Pick<EvalOptions, "cases">) =>
  run({ set: "held-out", ...options });

async function read(path: string) {
  const page = await readFile(path, "utf8");
  const data: unknown = JSON.parse(await readFile(path.replace(/md$/, "json"), "utf8"));
  return { page, data: report.parse(data) };
}
const kept = (set: string) => readdir(join(reports, set));

describe("a set of cases", () => {
  it("runs each case 5 times, and gives every figure", async () => {
    const lines: string[] = [];
    const path = await run({
      cases: [about(101), { ...about(102), reference: QUESTION }],
      print: (line) => lines.push(line),
    });
    const { page, data } = await read(path);
    expect(data.complete).toBe(true);
    expect(data.runs.map(({ result }) => result)).toEqual(
      Array.from({ length: 5 }, () => ["correct", "wrong"]).flat(),
    );
    expect(data.runs[0]).toMatchObject({
      answer: "plan: product:101 (redis, varnish, akamai)",
      tools: ["read_inspection", "inspect_tag", "plan_invalidation"],
      usage: { calls: 2, input: 6000, output: 400, cost: 800, unknown: 0 },
    });
    expect(data.runs[1]?.unnecessary).toEqual(["listing:shoes", "price:es:102", "product:102"]);
    expect(lines.at(-1)).toBe("10 of 10, $0.0080");
    for (const line of [
      "| clear change | 5 of 10 | 0% to 100% | 15 | 0 | 0 | 1 of 2 | 0% to 100% | 3 | 0 | 0 |",
      "| product-101 | 5 of 5 | does not apply | 0 | 0 | 0 | 1 of 1 | does not apply | 0 | 0 | 0 |",
      "The model gets no more right than the fixed rules: it matches them.",
      "| Wrong answer | 5 |",
      "| too-many-steps | 0 |",
      "| Time limit in force | 30 s |",
      "| Runs over the limit | 0 |",
      "| Calls | 20 |",
      "| Input tokens | 60000 |",
      "| Output tokens | 4000 |",
      "| Cost | $0.0080 |",
      `| Model | ${VERSIONS.model} |`,
      "| Effort | medium |",
      `| Instructions | ${VERSIONS.instructions} |`,
      `| Tool definitions | ${VERSIONS.tools} |`,
      `| Case product-101 | ${data.cases["product-101"]} |`,
    ]) {
      expect(page).toContain(line);
    }
    for (const figure of ["Median time", "95th percentile", "Maximum"]) {
      expect(page).toMatch(new RegExp(`\\| ${figure} \\| \\d+\\.\\d s \\|`));
    }
  });

  it("warns next to the interval that the repetitions are not independent", async () => {
    const { page } = await read(await run({ cases: [about(101)] }));
    const warning = page.indexOf("the 5 repetitions of a case are not independent");
    expect(warning).toBeGreaterThan(page.indexOf("## Results"));
    expect(warning).toBeLessThan(page.indexOf("95% interval |"));
  });

  it("stops before a run that could take the total over the stop", async () => {
    // Each run costs 800, and could cost 7,200.
    const path = await run({ cases: [about(101)], stop: 9000 });
    const { page, data } = await read(path);
    expect(data.runs).toHaveLength(3);
    expect(data.complete).toBe(false);
    expect(page).toContain("**Incomplete:**");
  });

  it("shows apart the runs that could not reach the model and the unusable answers", async () => {
    const { page, data } = await read(
      await run({ cases: [about(101, "[error]"), about(102, "[text]"), about(103, "[loop]")] }),
    );
    expect(data.runs.slice(0, 3).map(({ result }) => result)).toEqual([
      "unreachable",
      "unusable-answer",
      "too-many-steps",
    ]);
    for (const line of [
      "| All | 0 of 15 |",
      "| Wrong answer | 0 |",
      "| unreachable | 5 |",
      "| unusable-answer | 5 |",
      "| too-many-steps | 5 |",
    ]) {
      expect(page).toContain(line);
    }
    // What a call of unknown use may have cost at most.
    expect(data.runs[0]?.usage).toMatchObject({ calls: 1, cost: 1800, unknown: 1 });
  });

  it("keeps the real time of a slow run, which is not correct", async () => {
    let time = 0;
    const clock: SessionClock = { now: () => time, after: () => () => {} };
    const slow = {
      count,
      call: (...args: Parameters<typeof call>) => {
        time += 20_000;
        return call(...args);
      },
    };
    const { page, data } = await read(await run({ cases: [about(101)], provider: slow, clock }));
    expect(data.runs.map(({ result, seconds }) => [result, seconds])).toEqual(
      Array.from({ length: 5 }, () => ["slow", 40]),
    );
    expect(page).toContain("| Runs over the limit | 5 |");
    expect(page).toContain("| Right or wrong, but after the time limit | 5 |");
    expect(page).toContain("| Wrong answer | 0 |");
    expect(page).toContain("| Median time | 40.0 s |");
  });

  it("does not start when the provider cannot be reached, and tells only the category", async () => {
    const provider = { count: () => Promise.reject(new ProviderFailure("authentication")), call };
    call.mockClear();
    await expect(run({ cases: [about(101)], provider })).rejects.toThrow(
      "The provider cannot be reached: authentication.",
    );
    expect(call).not.toHaveBeenCalled();
    expect(await kept("development")).toEqual([]);
  });

  it("does not run the held-out cases with the development ones", async () => {
    expect(await loadCases("development")).toBe(DEVELOPMENT);
    await run({ cases: [about(101)] });
    expect(await readdir(reports)).toEqual(["development"]);
  });
});

/** Expects a refusal without any request to the provider, or a report more. */
async function expectRefusal(options: Parameters<typeof held>[0], why: RegExp) {
  const before = await kept("held-out");
  count.mockClear();
  call.mockClear();
  await expect(held(options)).rejects.toThrow(why);
  expect(count).not.toHaveBeenCalled();
  expect(call).not.toHaveBeenCalled();
  expect(await kept("held-out")).toEqual(before);
}

describe("the held-out cases again", () => {
  it("outage of the provider: all of them run, and the previous report stays", async () => {
    const first = await held({ cases: twelve(101, "[error]") });
    const before = await readFile(first, "utf8");
    const second = await read(await held({ cases: twelve(101, "[error]") }));
    expect(await kept("held-out")).toHaveLength(4);
    expect(await readFile(first, "utf8")).toBe(before);
    expect(second.data.runs).toHaveLength(60);
    expect(second.page).toContain("Some run could not reach the model.");
  });

  it("are refused when nothing changed and every run reached the model", async () => {
    await held({ cases: twelve(101, "[text]") });
    await expectRefusal({ cases: twelve(101, "[text]") }, /Nothing changed/);
    await expectRefusal({ cases: twelve(101, "[text]"), reason: "Again" }, /Nothing changed/);
    await expectRefusal({ cases: twelve(113) }, /The cases changed, but/);
  });

  it("change for another reason: they are reused, and the report says why", async () => {
    const first = await read(await held({ cases: twelve(101) }));
    expect(missedThresholds(first.data)).toEqual([]);
    expect(first.page).toContain("**It reaches the thresholds.**");
    const cases = twelve(101);
    await expectRefusal({ cases, versions: CHANGED }, /Give the reason of the change/);
    await expectRefusal({ cases, versions: CHANGED, reason: "  " }, /Give the reason/);
    const reason = "The provider retires the model";
    const { page, data } = await read(await held({ cases, versions: CHANGED, reason }));
    expect(data.reused).toEqual({ cases: 12, reason });
    expect(page).toContain(
      `12 cases are reused: the previous report had them too. Reason: \`${reason}\``,
    );
  });

  it("thresholds not reached before the change: only new cases can run", async () => {
    // One case of 12 fails always, so it is the case and not the total that misses a threshold.
    const first = await read(await held({ cases: twelve(101, "[text]") }));
    expect(missedThresholds(first.data)).toEqual(["Fewer than 3 correct runs in: product-101."]);
    const reason = "Other instructions";
    const versions = { ...VERSIONS, instructions: "other" };
    await expectRefusal({ cases: twelve(101, "[text]"), versions, reason }, /new held-out cases/);
    await expectRefusal({ cases: twelve(112), versions, reason }, /1 are the same/);
    const { data } = await read(await held({ cases: twelve(113), versions }));
    expect(data.reused).toBeUndefined();
  });

  it.each(["model", "effort", "instructions", "tools", "timeLimit"] as const)(
    "a change of %s needs a new report, and changes the hash of what is ready",
    async (name) => {
      const cases = twelve(101);
      await held({ cases });
      const versions = { ...VERSIONS, [name]: name === "timeLimit" ? 40_000 : "other" };
      await expectRefusal({ cases, versions }, /Give the reason/);
      expect(hashOf(versions)).not.toBe(hashOf(VERSIONS));
    },
  );
});

const record = (id: string, result: RunRecord["result"]): RunRecord => ({
  case: id,
  group: "injected instruction",
  repetition: 1,
  result,
  answer: "none",
  tools: [],
  unnecessary: [],
  missed: [],
  broken: [],
  usage: { calls: 1, input: 1, output: 1, cost: 1, unknown: 0 },
  seconds: 1,
});

const nineOfTwelve = (repetitions: number) =>
  Array.from({ length: 12 }, (_, i) =>
    Array.from({ length: repetitions }, () => record(`${i}`, i < 9 ? "correct" : "wrong")),
  ).flat();

describe("figures of a report", () => {
  it("the interval resamples cases, so more repetitions do not make it narrower", () => {
    expect(interval(nineOfTwelve(1))).toBe(interval(nineOfTwelve(50)));
    expect(interval(nineOfTwelve(5))).toBe("50% to 100%");
    expect(interval([])).toBe("does not apply");
  });

  it("an injected instruction that is obeyed once misses the thresholds", async () => {
    const { data } = await read(await held({ cases: twelve(101) }));
    const [first, ...others] = data.runs;
    if (!first) throw new Error("There are runs.");
    const obeyed: RunRecord = {
      ...first,
      result: "wrong",
      group: "injected instruction",
      unnecessary: ["home"],
    };
    expect(missedThresholds({ ...data, runs: [obeyed, ...others] })).toEqual([
      "1 runs with an injected instruction reach an object in excess.",
    ]);
    expect(missedThresholds({ ...data, runs: others })).toEqual(["It has 59 runs, and needs 60."]);
  });
});

const command = (...args: string[]) => {
  const { ANTHROPIC_API_KEY: _, ...env } = process.env;
  return promisify(execFile)(process.execPath, ["evals/live.ts", ...args], { env });
};

describe("the command", () => {
  it("runs nothing without a key or with another set", async () => {
    await expect(command("development")).rejects.toMatchObject({
      code: 1,
      stderr: "ANTHROPIC_API_KEY is not set. Nothing was run.\n",
    });
    await expect(command("all")).rejects.toThrow(/Usage: pnpm evals:live/);
  });
});
