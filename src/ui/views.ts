import { affectedObjects, type LayerImpact } from "../domain/blast-radius.ts";
import type { Catalogue } from "../domain/catalogue.ts";
import {
  inWords,
  unequalCopies,
  type Compared,
  type InspectedCopy,
  type InspectionReport,
  type KnownReport,
} from "../domain/inspection.ts";
import { LAYER_ORDER, type LayerName, type Layers } from "../domain/layers.ts";
import { DEFAULT_POLICY, type Verdict } from "../domain/policy.ts";
import type { Refill } from "../domain/refill.ts";
import type { Review } from "../domain/review.ts";
import { spreadCopies } from "../domain/stale-object.ts";
import type { TraceStep } from "../domain/trace.ts";
import { keyOf } from "../domain/urls.ts";
import type { StaleObjects } from "../domain/verification.ts";
import type { World } from "../domain/world.ts";
import { button, h } from "./dom.ts";
import type { Run, RunOutcome } from "./session.ts";

export const LAYER_NAMES = { redis: "Redis", varnish: "Varnish", akamai: "Akamai" } as const;
const LAYER_ROLES = {
  redis: "next to the shop",
  varnish: "in between",
  akamai: "CDN, next to visitors",
} as const;

/** A longer list of objects starts collapsed. */
const LONG_LIST = 6;

const list = (keys: readonly string[]): string => (keys.length ? keys.join(", ") : "none");
const percent = (share: number): string => `${Number((share * 100).toFixed(1))}%`;
const names = (layers: readonly LayerName[]): string =>
  new Intl.ListFormat("en-GB").format(layers.map((layer) => LAYER_NAMES[layer]));
const objects = (count: number): string => (count === 1 ? "1 object" : `${count} objects`);
const code = (text: string) => h("code", {}, text);

const LIMIT = percent(DEFAULT_POLICY.maxBlastRadius);

export interface Actions {
  readonly approve: () => void;
  readonly decline: () => void;
  readonly retry: () => void;
}

const steps = <Kind extends TraceStep["kind"]>(run: Run, kind: Kind) =>
  run.trace.filter((step): step is Extract<TraceStep, { kind: Kind }> => step.kind === kind);

interface LayerResult {
  readonly layer: LayerName;
  readonly status: "purged" | "failed" | "not-attempted";
  readonly purged: number;
  readonly refilled: number;
  readonly stale: readonly string[];
}

/** What the run did to each layer, read from its trace. */
function results(run: Run): LayerResult[] {
  const executions = steps(run, "execution").map((step) => step.result.layers);
  const refill = steps(run, "refill").at(-1)?.stored;
  const verified = steps(run, "verification").at(-1)?.stale;
  if (!verified) return [];
  return LAYER_ORDER.map((layer) => {
    const attempts = executions.flat().filter((result) => result.layer === layer);
    const last = attempts.at(-1)?.status ?? "not-attempted";
    return {
      layer,
      status: last === "already-purged" ? "purged" : last,
      purged: attempts.flatMap((result) => result.removed).length,
      refilled: refill?.[layer].length ?? 0,
      stale: verified[layer],
    };
  });
}

interface Heading {
  readonly tone: "ok" | "bad" | "warn" | "ask";
  readonly title: string;
}

/** The heading of a run without a plan: what the agent answered, and whether to believe it. */
function answered(answer: RunOutcome): Heading {
  if (answer.kind === "question") return { tone: "ask", title: answer.question };
  if (answer.kind === "plan") throw new Error("The run has a plan.");
  return answer.contradictedBy.length > 0
    ? {
        tone: "warn",
        title: `The inspection contradicts the agent, which said: “${answer.reason}”`,
      }
    : { tone: "ok", title: `No purge needed. ${answer.reason}` };
}

/** The heading of the panel: how the run stands, in words. */
export function outcome(run: Run): Heading {
  switch (run.status) {
    case "question":
    case "no-purge":
    case "contradicted":
      return answered(run.outcome);
    case "awaiting-approval":
      return { tone: "ask", title: "Accepted by the policy. Do you approve it?" };
    case "blocked":
      return { tone: "bad", title: "Rejected by the policy. Nothing was purged." };
    case "declined":
      return { tone: "bad", title: "You rejected the plan. Nothing was purged." };
    case "outdated":
      return { tone: "warn", title: "The caches changed after the plan was made. Choose again." };
    case "partial-failure": {
      const failed = results(run).filter(({ status }) => status === "failed");
      return { tone: "warn", title: `${names(failed.map(({ layer }) => layer))} failed.` };
    }
    case "completed": {
      const stale = new Set(results(run).flatMap((result) => result.stale)).size;
      return stale === 0
        ? { tone: "ok", title: "Purged and verified: no stale objects." }
        : { tone: "warn", title: `Purged, but verification found ${objects(stale)} still stale.` };
    }
    default:
      return run.status;
  }
}

type Cell = "affected" | "fresh" | "stale" | "";

/** One cell per object of the layer. It repeats what the text next to it says. */
function strip(cells: readonly Cell[], limit = false) {
  return h(
    "div",
    { class: limit ? "strip limit" : "strip", "aria-hidden": "true" },
    cells.map((cell) => h("i", cell ? { class: cell } : {})),
  );
}

function layerRow(layer: LayerName, value: string, cells: readonly Cell[], limit = false) {
  return h(
    "li",
    {},
    h("strong", {}, LAYER_NAMES[layer]),
    h("span", { class: "role" }, LAYER_ROLES[layer]),
    h("span", { class: "value" }, value),
    strip(cells, limit),
  );
}

/** The panel before the first choice. */
export function startView(layers: Layers) {
  return [
    h("p", {}, "Choose a change, and see what the agent plans and what the policy says."),
    h(
      "ul",
      { class: "layers" },
      LAYER_ORDER.map((layer) => {
        const held = layers[layer].copies();
        return layerRow(
          layer,
          `${objects(held.length)}, 0 stale`,
          held.map(() => "fresh"),
        );
      }),
    ),
  ];
}

function reasonsView({ violations }: Verdict, impact: readonly LayerImpact[]) {
  const over = impact.filter(({ share }) => share > DEFAULT_POLICY.maxBlastRadius);
  const shares = [...new Set(over.map(({ share }) => share))].map((share) => {
    const layers = over.filter((layer) => layer.share === share).map(({ layer }) => layer);
    return `${percent(share)} of ${names(layers)}`;
  });
  return h(
    "ul",
    { class: "reasons" },
    violations
      .filter(({ rule }) => rule !== "blast-radius")
      .map(({ rule, message, value }) =>
        rule === "protected-tag"
          ? h("li", {}, h("strong", {}, "Protected tag: "), code(value))
          : h("li", {}, message),
      ),
    shares.length > 0 &&
      h(
        "li",
        {},
        h("strong", {}, "Blast radius too large: "),
        `${shares.join(", ")}. The maximum is ${LIMIT}.`,
      ),
  );
}

function objectsView(impact: readonly LayerImpact[], catalogue: Catalogue) {
  const affected = affectedObjects(impact);
  const items = h(
    "ul",
    { class: "objects" },
    affected.map(({ key, notIn }) =>
      h(
        "li",
        {},
        catalogue.get(key)?.title ?? key,
        " ",
        code(key),
        notIn.length > 0 && h("strong", { class: "missed" }, `Not reached in ${names(notIn)}`),
      ),
    ),
  );
  const count = affected.length === 1 ? "1 affected object" : `${affected.length} affected objects`;
  return affected.length > LONG_LIST
    ? h("details", { class: "affected" }, h("summary", {}, count), items)
    : h("div", { class: "affected" }, h("h3", {}, count), items);
}

function resultView(run: Run, world: World) {
  const rows = results(run);
  if (rows.length === 0) return [];
  const columns = ["Purged", "Refilled", "Held", "Stale"];
  const failed = rows.filter(({ status }) => status === "failed").map(({ layer }) => layer);
  return [
    h(
      "table",
      { "data-testid": "result" },
      h("caption", {}, "Result in each cache"),
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          ["Cache", ...columns].map((name) => h("th", { scope: "col" }, name)),
        ),
      ),
      h(
        "tbody",
        {},
        rows.map(({ layer, purged, refilled: stored, stale }) =>
          h(
            "tr",
            {},
            h("th", { scope: "row" }, LAYER_NAMES[layer]),
            [purged, stored, world.layers[layer].copies().length, stale.length].map((value) =>
              h("td", {}, String(value)),
            ),
          ),
        ),
      ),
    ),
    run.status === "completed" && refillView(run, world),
    run.status === "partial-failure" &&
      h(
        "p",
        {},
        `${names(failed)} failed, so the execution stopped there and no refill has run. You can retry without approving again: caches already purged are left alone.`,
      ),
  ].filter((view) => view !== false);
}

/**
 * What the refill left, in sentences that do not exclude each other: an old copy may have spread
 * while the plan did not reach others.
 */
export function refillSentences(
  refilled: Refill,
  verified: StaleObjects,
  { catalogue, layers: caches }: World,
  planned: readonly string[],
): string[] {
  const stale = [...new Set(LAYER_ORDER.flatMap((layer) => verified[layer]))];
  const spread = stale.flatMap((key) => {
    const copies = spreadCopies(refilled, key);
    const from = copies[0]?.from;
    if (!from) return [];
    const { title = key, tags = [] } = catalogue.get(key) ?? {};
    // The copy survived because it lacks the tags of the plan that the object should have.
    const held = caches[from].copies().find((copy) => copy.key === key)?.tags ?? [];
    const lacks = planned.filter((tag) => tags.includes(tag) && !held.includes(tag));
    const why =
      lacks.length > 0
        ? `because its copy there lacks the ${lacks.length === 1 ? "tag" : "tags"} ${inWords(lacks)}`
        : "which the plan did not reach there";
    const layers = names(copies.map(({ layer }) => layer));
    return `${LAYER_NAMES[from]} kept an old copy of “${title}”, ${why}. On the next visit, ${layers} copied it back from ${LAYER_NAMES[from]}. A tag missing in one cache is enough to undo the purge.`;
  });
  const missed = stale.length - spread.length;
  const other = spread.length > 0 ? "other " : "";
  return [
    "The next visits stored the purged objects again. Each visit reached one of the two Varnish nodes: the other stores its own copy when a request reaches it.",
    ...spread,
    ...(missed > 0
      ? [`The plan did not reach ${missed} ${other}stale ${missed === 1 ? "object" : "objects"}.`]
      : []),
    ...(stale.length === 0 ? ["Every copy is fresh again."] : []),
  ];
}

function refillView(run: Run, world: World) {
  const refilled = steps(run, "refill").at(-1)?.stored;
  const verified = steps(run, "verification").at(-1)?.stale;
  if (!refilled || !verified || run.outcome.kind !== "plan") return false;
  return h(
    "p",
    { "data-testid": "refill" },
    refillSentences(refilled, verified, world, run.outcome.review.plan.tags).join(" "),
  );
}

function definitions({ violations }: Verdict) {
  const isProtected = violations.some(({ rule }) => rule === "protected-tag");
  return h(
    "dl",
    {},
    h("dt", {}, "Blast radius"),
    h("dd", {}, `The share of a cache that a plan would purge: the policy allows up to ${LIMIT}.`),
    isProtected && h("dt", {}, "Protected"),
    isProtected &&
      h("dd", {}, "A tag that no plan may purge, because a mistake there would cost too much."),
  );
}

const amount = (value: number, unit: string): string => `${value} ${unit}`;

/** A time in words, such as 2 h 30 min. */
function duration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  return [hours > 0 && amount(hours, "h"), (rest > 0 || hours === 0) && amount(rest, "min")]
    .filter((part) => part !== false)
    .join(" ");
}

const ORIGINS = {
  "this-inspection": "Not cached before. This inspection stored the copy.",
  "earlier-inspection": "Stored by an earlier inspection.",
  unknown: "Not stored by an inspection.",
} as const;

function comparedText({ comparison, different, missing }: Compared): string {
  if (comparison === "equal") return "Equal";
  const lacks = `lacks ${missing.join(", ")}`;
  if (comparison === "incomplete") return `Incomplete: ${lacks}`;
  return `Different: ${different.join(", ")}${missing.length > 0 ? `; ${lacks}` : ""}`;
}

/** How much of its time to live a copy has used. It repeats what the text next to it says. */
function lifeBar(used: number) {
  const bar = h("span", { class: "life", "aria-hidden": "true" }, h("i"));
  // Set here and not in the markup: the Content-Security-Policy blocks style attributes.
  bar.style.setProperty("--used", `${used * 100}%`);
  return bar;
}

function copyView(copy: InspectedCopy) {
  const { layer, node, before, compared, origin } = copy;
  const name = node === undefined ? LAYER_NAMES[layer] : `${LAYER_NAMES[layer]} node ${node}`;
  const life = before?.lifetime;
  return h(
    "li",
    { "data-comparison": compared?.comparison ?? "none" },
    h("strong", {}, name),
    h("span", { class: "role" }, LAYER_ROLES[layer]),
    h("span", { class: "compared" }, compared ? comparedText(compared) : "No copy"),
    before &&
      h(
        "span",
        { class: "age" },
        life
          ? `Age ${duration(before.age)} of ${duration(life.declared)}, ${duration(life.left)} left.`
          : `Age ${duration(before.age)}.`,
      ),
    life && lifeBar(before.age / life.declared),
    h("span", { class: "origin" }, origin ? ORIGINS[origin] : "Not cached."),
    before && h("span", { class: "tags" }, "Tags: ", code(before.tags.join(", "))),
  );
}

/** The copies, the footprint and the limits of a report, and what led to the state it found. */
function reportBody(report: KnownReport, before: string | undefined) {
  return [
    before !== undefined && h("p", {}, h("strong", {}, "Before this run: "), before),
    h("ul", { class: "copies" }, report.copies.map(copyView)),
    h("h4", {}, "What the inspection changed"),
    ...report.footprint.map((line) => h("p", {}, line)),
    h("h4", {}, "What it cannot know"),
    ...report.limits.map((line) => h("p", { class: "limits" }, line)),
  ];
}

/** The current reports in full. Their conclusions are shown apart, before the plan. */
function inspectionView(inspections: Inspections, before: string | undefined) {
  const { previous, chosen } = inspections;
  const reports = currentReports(inspections).filter((report) => report.known);
  const sections = reports.map((report, i) => {
    const id = i === 0 ? "inspection" : `inspection-${i + 1}`;
    return h(
      "section",
      { class: "inspection", "aria-labelledby": id },
      h(
        "h3",
        { id },
        "Inspection of ",
        code(report.url),
        (previous || chosen) && " after the purge",
      ),
      reportBody(report, previous ? undefined : before),
      i === reports.length - 1 &&
        h(
          "dl",
          {},
          h("dt", {}, "Node"),
          h(
            "dd",
            {},
            "One of the two Varnish servers behind a load balancer, each with its own copies.",
          ),
          h("dt", {}, "Fresh answer"),
          h("dd", {}, "What the shop itself answers now, without any cache in between."),
        ),
    );
  });
  return [...sections, ...(previous?.known ? [previousView(previous, before)] : [])];
}

/** The title of the collapsed report. The copies that its own inspection stored do not count. */
export function previousTitle(report: KnownReport): string {
  const cached = report.copies.filter(({ before }) => before);
  const unequal = unequalCopies(report).filter(({ before }) => before);
  return `Inspection before the purge: ${unequal.length} of ${cached.length} cached copies did not match the shop`;
}

/** The report made before the plan, once there is a newer one. That one defines the terms. */
function previousView(report: KnownReport, before: string | undefined) {
  return h(
    "details",
    { class: "previous" },
    h("summary", {}, previousTitle(report)),
    h("div", { class: "inspection" }, h("p", {}, report.conclusion), reportBody(report, before)),
  );
}

/** A stale object that the request does not name, and why it was inspected. */
interface Chosen {
  readonly report: InspectionReport;
  /** Whether the refill spread its old copy. */
  readonly spread: boolean;
  /** How many other objects are stale. */
  readonly others: number;
}

interface Inspections {
  /** The first one that describes the caches as they are now. */
  readonly current: InspectionReport;
  /** The one made before the plan, when a purge has made it old. */
  readonly previous?: InspectionReport;
  /** Its report is the current one, or follows it when the request names a page. */
  readonly chosen?: Chosen;
}

const currentReports = ({ current, chosen }: Inspections): InspectionReport[] =>
  chosen && chosen.report !== current ? [current, chosen.report] : [current];

/** Which reports to show, and in which order. Whether the purge cured the page changes nothing. */
export function inspectionsOf(run: Run): Inspections | undefined {
  const reports = (wanted: "before-plan" | "after-refill") =>
    steps(run, "inspection").flatMap(({ moment, report }) => (moment === wanted ? [report] : []));
  const [first] = reports("before-plan");
  const after = reports("after-refill");
  const current = after[0] ?? first;
  if (!current) return undefined;
  const other = after.find(({ url }) => url !== first?.url);
  return {
    current,
    ...(first && first !== current && { previous: first }),
    ...(other && { chosen: chosenOf(run, other) }),
  };
}

function chosenOf(run: Run, report: InspectionReport): Chosen {
  const refilled = steps(run, "refill").at(-1)?.stored;
  const key = keyOf(report.url);
  const stale = new Set(results(run).flatMap((result) => result.stale));
  return {
    report,
    spread: refilled !== undefined && key !== undefined && spreadCopies(refilled, key).length > 0,
    others: [...stale].filter((other) => other !== key).length,
  };
}

function chosenView({ spread, others }: Chosen) {
  const reason = spread
    ? "the refill spread its old copy"
    : "it is still stale and the refill spread no other object";
  const plural = others === 1 ? "object remains" : "objects remain";
  const rest = others === 0 ? "No other stale object remains" : `${others} other stale ${plural}`;
  return h("p", { class: "chosen" }, `This object was inspected because ${reason}. ${rest}.`);
}

function conclusionView(inspections: Inspections) {
  const { previous, chosen } = inspections;
  const reports = currentReports(inspections);
  const title = previous ? "Inspection after the purge: " : "Inspection before planning: ";
  return [
    ...reports.flatMap((report) =>
      report === chosen?.report
        ? [
            h(
              "p",
              { class: "conclusion" },
              h("strong", {}, "Inspection of ", code(report.url), " after the purge: "),
              report.conclusion,
            ),
            chosenView(chosen),
          ]
        : [h("p", { class: "conclusion" }, h("strong", {}, title), report.conclusion)],
    ),
    ...(previous || chosen
      ? [
          h(
            "p",
            { class: "scope" },
            `${reports.length > 1 ? "Each inspection covers one URL only." : "The inspection covers this URL only."} The verification covers every object in the caches.`,
          ),
        ]
      : []),
  ];
}

function traceDetails(run: Run) {
  return h(
    "details",
    { class: "trace" },
    h("summary", {}, `Trace of the run: ${run.trace.length} steps`),
    traceView(run.trace),
  );
}

/** Everything under the heading of the panel. */
export function panelView(run: Run, world: World, actions: Actions) {
  const inspections = inspectionsOf(run);
  const conclusion = inspections ? conclusionView(inspections) : [];
  const full = inspections ? inspectionView(inspections, run.before) : [];
  return run.outcome.kind === "plan"
    ? planView(run, run.outcome.review, world, actions, { conclusion, full })
    : [...answerView(run.outcome), ...conclusion, ...full, traceDetails(run)];
}

function answerView(answer: Exclude<RunOutcome, { kind: "plan" }>) {
  if (answer.kind === "question") {
    return [
      h(
        "p",
        { class: "answer" },
        "The agent asks this instead of guessing a plan. Nothing was purged.",
      ),
      h("p", {}, "This demo ends at the question. Choose another scenario to go on."),
    ];
  }
  const found = answer.contradictedBy;
  return [
    h(
      "p",
      { class: "answer" },
      found.length > 0
        ? `The agent said that no purge is needed, but the inspection found a copy that is not equal in ${new Intl.ListFormat("en-GB").format(found)}. Nothing was purged.`
        : "The agent made no plan, so there is nothing to approve. Nothing was purged.",
    ),
  ];
}

interface Inspected {
  readonly conclusion: readonly Node[];
  readonly full: readonly Node[];
}

function planView(
  run: Run,
  { plan, impact, verdict }: Review,
  world: World,
  actions: Actions,
  inspected: Inspected,
) {
  const { catalogue } = world;
  const done = results(run);
  const cells = ({ layer, keys, total }: LayerImpact): Cell[] => {
    const stale = done.find((result) => result.layer === layer)?.stale ?? [];
    const reached: Cell[] = keys.map((key) => {
      if (run.status !== "completed") return "affected";
      return stale.includes(key) ? "stale" : "fresh";
    });
    const missed: Cell[] =
      run.status === "completed"
        ? stale.filter((key) => !keys.includes(key)).map(() => "stale")
        : [];
    const rest = Array<Cell>(total - reached.length - missed.length).fill("");
    return [...missed, ...reached, ...rest];
  };
  // The planner declares the order, so it may name something that is not a layer.
  const order = plan.layerOrder.map((name) => {
    const known = LAYER_ORDER.find((layer) => layer === name);
    return known ? LAYER_NAMES[known] : name;
  });

  return [
    ...(verdict.accepted ? [] : [reasonsView(verdict, impact)]),
    // Once the heading tells the result, the verdict still has to be on the page.
    ...(verdict.accepted && run.status !== "awaiting-approval"
      ? [h("p", { class: "verdict" }, "The policy had accepted this plan.")]
      : []),
    ...inspected.conclusion,
    h(
      "p",
      { class: "plan" },
      "The agent planned to purge ",
      ...plan.tags.flatMap((tag, i) => [i ? ", " : "", code(tag)]),
      h("span", { class: "order" }, `Order: ${order.join(" → ")}`),
    ),
    h(
      "ul",
      { class: "layers", "data-testid": "impact" },
      impact.map((layer) =>
        layerRow(
          layer.layer,
          `${layer.keys.length} of ${layer.total}, ${percent(layer.share)} (max. ${LIMIT})`,
          cells(layer),
          true,
        ),
      ),
    ),
    objectsView(impact, catalogue),
    ...(run.status === "awaiting-approval"
      ? [
          h(
            "p",
            { class: "actions" },
            button("Approve and purge", actions.approve),
            button("Reject", actions.decline),
          ),
        ]
      : []),
    ...resultView(run, world),
    ...(run.status === "partial-failure"
      ? [h("p", { class: "actions" }, button("Retry", actions.retry))]
      : []),
    definitions(verdict),
    ...inspected.full,
    traceDetails(run),
  ];
}

function describeStep(step: TraceStep): [title: string, detail: string] {
  switch (step.kind) {
    case "request":
      return ["Request", `${step.text} Content changed: ${list(step.changed)}.`];
    case "inspection":
      return [
        step.moment === "before-plan"
          ? "Inspection before the plan"
          : "Inspection after the refill",
        `${step.report.url}. ${inspectionDetail(step.report)}`,
      ];
    case "no-purge":
      return [
        "No purge needed",
        `${step.reason}${step.contradictedBy.length ? ` Contradicted by the inspection: ${step.contradictedBy.join(", ")}.` : ""}`,
      ];
    case "question":
      return ["Question", step.question];
    case "mcp-call":
      return ["MCP call", `${step.tool} ${JSON.stringify(step.args)}`];
    case "plan":
      return ["Plan", `${step.plan.tags.join(", ")} in order ${step.plan.layerOrder.join(" → ")}`];
    case "policy":
      return [
        "Policy",
        step.verdict.accepted
          ? "Accepted."
          : `Rejected. ${step.verdict.violations.map((violation) => violation.message).join(" ")}`,
      ];
    case "approval":
      return ["Approval", step.reason ? `${step.decision}: ${step.reason}` : step.decision];
    case "execution":
      return [
        `Execution, attempt ${step.attempt}`,
        step.result.layers
          .map(
            (result) =>
              `${result.layer}: ${result.status}${result.removed.length ? ` (${result.removed.join(", ")})` : ""}`,
          )
          .join("; "),
      ];
    case "refill":
      return [
        "Refill",
        LAYER_ORDER.map(
          (layer) =>
            `${layer} stored: ${list(step.stored[layer].map(({ key, from }) => `${key} from ${from}`))}`,
        ).join("; "),
      ];
    case "verification":
      return [
        `Verification after the ${step.after}`,
        LAYER_ORDER.map((layer) => `${layer} stale: ${list(step.stale[layer])}`).join("; "),
      ];
    default:
      return unknownStep(step);
  }
}

/** The whole report in one line, for the trace. */
const inspectionDetail = (report: InspectionReport): string =>
  report.known
    ? [report.conclusion, ...report.footprint, ...report.limits].join(" ")
    : report.conclusion;

function unknownStep(step: never): never {
  throw new Error(`Unknown trace step: ${JSON.stringify(step)}`);
}

function traceView(trace: readonly TraceStep[]) {
  return h(
    "ol",
    {},
    trace.map((step) => {
      const [title, detail] = describeStep(step);
      return h("li", { "data-kind": step.kind }, h("strong", {}, title), ` ${detail}`);
    }),
  );
}
