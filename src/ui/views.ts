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
import { spreadCause, type SpreadCause } from "../domain/stale-object.ts";
import type { TraceStep } from "../domain/trace.ts";
import { keyOf } from "../domain/urls.ts";
import type { StaleObjects } from "../domain/verification.ts";
import type { World } from "../domain/world.ts";
import { RUN_LIMIT_MS, type Failure, type Usage } from "../protocol/live.ts";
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
const tagWord = (tags: readonly string[]): string => (tags.length === 1 ? "tag" : "tags");

const LIMIT = percent(DEFAULT_POLICY.maxBlastRadius);

export interface Actions {
  readonly approve: () => void;
  readonly decline: () => void;
  readonly retry: () => void;
  /** Runs the same scenario with the fake, after a live run that failed. */
  readonly useFake: () => void;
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
  readonly tone: "ok" | "bad" | "warn" | "ask" | "wait";
  readonly title: string;
}

const FAILURES: Readonly<Record<Failure, string>> = {
  off: "The live model is off.",
  "daily-cap": "The live model has reached its daily cap.",
  "no-answer-in-time": "The live model gave no answer in time.",
  unreachable: "The live model could not be reached.",
  declined: "The live model declined the request.",
  "too-many-steps": "The live model needed too many steps.",
  "input-too-large": "The input for the live model was too large.",
  "unusable-answer": "The live model gave an unusable answer.",
};

/** The heading of a run without a plan: what the agent answered, and whether to believe it. */
function answered({ outcome: answer, status }: Run): Heading {
  switch (answer.kind) {
    case "question":
      return { tone: "ask", title: answer.question };
    case "planning":
      return { tone: "wait", title: "The live model is planning…" };
    case "failed":
      return { tone: "bad", title: `${FAILURES[answer.reason]} Nothing was purged.` };
    case "no-purge": {
      if (status !== "contradicted") {
        return { tone: "ok", title: `No purge needed. ${answer.reason}` };
      }
      const by = answer.contradictedBy.length > 0 ? "The inspection" : "Verification";
      return { tone: "warn", title: `${by} contradicts the agent, which said: “${answer.reason}”` };
    }
    case "plan":
      throw new Error("The run has a plan.");
    default:
      return answer satisfies never;
  }
}

/** The heading of the panel: how the run stands, in words. */
export function outcome(run: Run): Heading {
  switch (run.status) {
    case "question":
    case "no-purge":
    case "contradicted":
    case "planning":
    case "failed":
      return answered(run);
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
  world: World,
  planned: readonly string[],
): string[] {
  const stale = [...new Set(LAYER_ORDER.flatMap((layer) => verified[layer]))];
  const spread = stale.flatMap((key) => {
    const cause = spreadCause(refilled, key, world, planned);
    if (!cause) return [];
    const { from, to, lacks } = cause;
    const title = world.catalogue.get(key)?.title ?? key;
    const why =
      lacks.length > 0
        ? `because its copy there lacks the ${tagWord(lacks)} ${inWords(lacks)}`
        : "which the plan did not reach there";
    return `${LAYER_NAMES[from]} kept an old copy of “${title}”, ${why}. On the next visit, ${names(to)} copied it back from ${LAYER_NAMES[from]}. A tag missing in one cache is enough to undo the purge.`;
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

/** A term, the forms in which a text may use it, and its only definition. */
const GLOSSARY = [
  {
    term: "Blast radius",
    forms: ["blast radius"],
    definition: `The share of a cache that a plan would purge: the policy allows up to ${LIMIT}.`,
  },
  {
    term: "Protected",
    forms: ["protected"],
    definition: "A tag that no plan may purge, because a mistake there would cost too much.",
  },
  {
    term: "Node",
    forms: ["node", "nodes"],
    definition: "One of the two Varnish servers behind a load balancer, each with its own copies.",
  },
  {
    term: "Fresh answer",
    forms: ["fresh answer", "fresh answers"],
    definition: "What the shop itself answers now, without any cache in between.",
  },
  {
    term: "Refill",
    forms: ["refill", "refills", "refilled"],
    definition:
      "The visits after a purge that make the caches store copies again, including an old one if a cache nearer the shop still holds it.",
  },
] as const;

type Term = (typeof GLOSSARY)[number]["term"];

/** The text of a part in view when it is drawn: every `details` starts closed. */
function textInView(part: Node): string {
  const children = [...part.childNodes];
  if (children.length === 0) return part.textContent ?? "";
  return children
    .filter(({ nodeName }) => part.nodeName !== "DETAILS" || nodeName === "SUMMARY")
    .map(textInView)
    .join(" ");
}

/**
 * The terms that the text in view uses, and those defined in any case, once each. The text may come
 * from a model: it only chooses among the fixed definitions.
 */
function definitionsView(text: string, always: readonly Term[]) {
  const words = text.replaceAll(/\s+/g, " ");
  const defined = GLOSSARY.filter(
    ({ term, forms }) =>
      always.includes(term) || new RegExp(`\\b(?:${forms.join("|")})\\b`, "i").test(words),
  );
  if (defined.length === 0) return [];
  return [
    h(
      "dl",
      {},
      defined.flatMap(({ term, definition }) => [h("dt", {}, term), h("dd", {}, definition)]),
    ),
  ];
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

/** What led to the state that the inspection made before the plan found. */
const beforeView = (before: string | undefined) =>
  before !== undefined && h("p", {}, h("strong", {}, "Before this run: "), before);

const REPORT_PARTS = "the inspection: copies, footprint and limits";

/** What the control of a report does. The style sheet shows one of the two, so no script has to. */
const controlText = (url: string) => [
  h("span", { class: "when-closed" }, `Show ${REPORT_PARTS}`),
  h("span", { class: "when-open" }, `Hide ${REPORT_PARTS}`),
  h("span", { class: "unseen" }, ` for ${url}`),
];

/** The copies, the footprint and the limits of a report. */
function reportBody(report: KnownReport) {
  return [
    h("ul", { class: "copies" }, report.copies.map(copyView)),
    h("h4", {}, "What the inspection changed"),
    ...report.footprint.map((line) => h("p", {}, line)),
    h("h4", {}, "What it cannot know"),
    ...report.limits.map((line) => h("p", { class: "limits" }, line)),
  ];
}

/** One inspection: what led to it if it is told here, its conclusion, why the object is stale, and the control of its report. */
function inspectionView(
  report: InspectionReport,
  id: string,
  { previous, chosen }: Inspections,
  cause: SpreadCause | undefined,
  spreadAny: boolean,
  before: string | undefined,
) {
  const isChosen = report === chosen?.report;
  const title = previous ? "Inspection after the purge: " : "Inspection before planning: ";
  const summary = [
    beforeView(before),
    h(
      "p",
      { class: "conclusion" },
      isChosen
        ? h("strong", {}, "Inspection of ", code(report.url), " after the purge: ")
        : h("strong", {}, title),
      report.conclusion,
    ),
    isChosen && chosenView(chosen, cause, spreadAny),
    !isChosen &&
      cause &&
      h("p", { class: "cause" }, "This page is still stale because ", ...causeText(cause), "."),
  ];
  // Nothing was asked about an unknown URL, so there is no report to open.
  if (!report.known) return h("div", { class: "inspection" }, ...summary);
  return h(
    "section",
    { class: "inspection", "aria-labelledby": id },
    ...summary,
    h(
      "details",
      { class: "report" },
      h("summary", {}, controlText(report.url)),
      h(
        "div",
        { class: "body" },
        h(
          "h3",
          { id },
          "Inspection of ",
          code(report.url),
          (previous || chosen) && " after the purge",
        ),
        reportBody(report),
      ),
    ),
  );
}

/** The current inspections, what they cover, and the one that a purge has made old. */
function inspectionsView(run: Run, world: World, inspections: Inspections) {
  const { previous, chosen } = inspections;
  const reports = currentReports(inspections);
  const spreadAny = results(run).some(({ stale }) => stale.some((key) => causeOf(run, world, key)));
  return [
    ...reports.map((report, i) =>
      inspectionView(
        report,
        i === 0 ? "inspection" : `inspection-${i + 1}`,
        inspections,
        causeOf(run, world, keyOf(report.url)),
        spreadAny,
        previous ? undefined : run.before,
      ),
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
    ...(previous?.known ? [previousView(previous, run.before)] : []),
  ];
}

/** The title of the collapsed report. The copies that its own inspection stored do not count. */
export function previousTitle(report: KnownReport): string {
  const cached = report.copies.filter(({ before }) => before);
  const unequal = unequalCopies(report).filter(({ before }) => before);
  return `Inspection before the purge: ${unequal.length} of ${cached.length} cached copies did not match the shop`;
}

/** The report made before the plan, once there is a newer one. */
function previousView(report: KnownReport, before: string | undefined) {
  return h(
    "details",
    { class: "previous" },
    h("summary", {}, `${previousTitle(report)}. `, controlText(report.url)),
    h(
      "div",
      { class: "inspection" },
      beforeView(before),
      h("p", {}, report.conclusion),
      reportBody(report),
    ),
  );
}

/** A stale object that the request does not name, and why it was inspected. */
interface Chosen {
  readonly report: InspectionReport;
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
  const key = keyOf(report.url);
  const stale = new Set(results(run).flatMap((result) => result.stale));
  return {
    report,
    others: [...stale].filter((other) => other !== key).length,
  };
}

/** Why the object of a report is stale, when the refill spread an old copy of it. */
function causeOf(run: Run, world: World, key: string | undefined): SpreadCause | undefined {
  const refilled = steps(run, "refill").at(-1)?.stored;
  if (!refilled || key === undefined || run.outcome.kind !== "plan") return undefined;
  return spreadCause(refilled, key, world, run.outcome.review.plan.tags);
}

function causeText({ from, lacks }: SpreadCause) {
  const spread = `the refill spread its old copy from ${LAYER_NAMES[from]}`;
  if (lacks.length === 0) return [spread];
  const tags = new Intl.ListFormat("en-GB")
    .formatToParts(lacks)
    .map(({ type, value }) => (type === "element" ? code(value) : value));
  return [`${spread}, which lacks the ${tagWord(lacks)} `, ...tags];
}

/** `spreadAny` tells whether the refill spread an old copy of any object. */
function chosenView({ others }: Chosen, cause: SpreadCause | undefined, spreadAny: boolean) {
  const notSpread = spreadAny
    ? "it is still stale"
    : "it is still stale and the refill spread no other object";
  const reason = cause ? causeText(cause) : [notSpread];
  const rest = ` ${others} other stale ${others === 1 ? "object remains" : "objects remain"}.`;
  return h(
    "p",
    { class: "chosen" },
    "This object was inspected because ",
    ...reason,
    ".",
    others > 0 && rest,
  );
}

function traceDetails(run: Run) {
  return h(
    "details",
    { class: "trace" },
    h("summary", {}, `Trace of the run: ${run.trace.length} steps`),
    traceView(run.trace),
  );
}

/** Everything under the heading of the panel, in the same order before and after a decision. */
export function panelView(run: Run, world: World, actions: Actions) {
  const inspections = inspectionsOf(run);
  const inspected = inspections ? inspectionsView(run, world, inspections) : [];
  const { outcome: answer } = run;
  const parts =
    answer.kind === "plan"
      ? [
          ...verdictView(run, answer.review),
          ...inspected,
          ...planView(run, answer.review, world, actions),
          ...resultView(run, world),
          ...(run.status === "partial-failure"
            ? [h("p", { class: "actions" }, button("Retry", actions.retry))]
            : []),
        ]
      : [...answerView(run, answer, world, actions), ...inspected];
  // While the model plans, there is no use to tell and the trace is not complete.
  const last = answer.kind === "planning" ? [] : [usageView(run), traceDetails(run)];
  const text = [outcome(run).title, ...[...parts, ...last].map(textInView)].join(" ");
  // A plan shows its blast radius without the words, and a report may use both terms once open.
  const always: Term[] = [
    ...(answer.kind === "plan" ? (["Blast radius"] as const) : []),
    ...(inspections && currentReports(inspections).some(({ known }) => known)
      ? (["Node", "Fresh answer"] as const)
      : []),
  ];
  return [...parts, ...definitionsView(text, always), ...last];
}

/** What the policy said, when the heading does not say all of it. */
function verdictView(run: Run, { impact, verdict }: Review) {
  if (!verdict.accepted) return [reasonsView(verdict, impact)];
  // Once the heading tells the result, the verdict still has to be on the page.
  return run.status === "awaiting-approval"
    ? []
    : [h("p", { class: "verdict" }, "The policy had accepted this plan.")];
}

const answerText = (...text: readonly string[]) => h("p", { class: "answer" }, text.join(" "));

function answerView(
  run: Run,
  answer: Exclude<RunOutcome, { kind: "plan" }>,
  { catalogue }: World,
  { useFake }: Actions,
) {
  switch (answer.kind) {
    case "question":
      return [
        answerText("The agent asks this instead of guessing a plan. Nothing was purged."),
        h("p", {}, "This demo ends at the question. Choose another scenario to go on."),
      ];
    case "planning":
      return [answerText(`Its answer comes here, in ${RUN_LIMIT_MS / 1000} seconds at most.`)];
    case "failed":
      return [
        answerText("This run has no plan. The simulated model can run the same scenario."),
        h("p", { class: "actions" }, button("Run it with the simulated model", useFake)),
      ];
    case "no-purge":
      return run.status === "contradicted"
        ? contradictionView(run, answer.contradictedBy, catalogue)
        : [
            answerText(
              "The agent made no plan, so there is nothing to approve. Nothing was purged.",
            ),
          ];
    default:
      return answer satisfies never;
  }
}

/** Who found that a purge was needed after all, and where. */
function contradictionView(run: Run, copies: readonly string[], catalogue: Catalogue) {
  const found = results(run).filter(({ stale }) => stale.length > 0);
  const keys = [...new Set(found.flatMap(({ stale }) => stale))];
  const inspected =
    copies.length > 0
      ? [`the inspection found a copy that is not equal in ${inWords(copies)}`]
      : [];
  const verified =
    keys.length > 0
      ? [
          `verification found ${keys.length} stale ${keys.length === 1 ? "object" : "objects"} in ${names(found.map(({ layer }) => layer))}`,
        ]
      : [];
  return [
    answerText(
      `The agent said that no purge is needed, but ${[...inspected, ...verified].join(", and ")}. Nothing was purged.`,
    ),
    keys.length > 0 &&
      h(
        "ul",
        { class: "objects", "data-testid": "stale" },
        keys.map((key) => h("li", {}, catalogue.get(key)?.title ?? key, " ", code(key))),
      ),
  ].filter((view) => view !== false);
}

const number = new Intl.NumberFormat("en-GB");
const plural = (count: number, one: string): string =>
  `${number.format(count)} ${one}${count === 1 ? "" : "s"}`;

/** Model, calls, tokens, cost and time. What the provider did not report is said to be unknown. */
function usageText(step: Extract<TraceStep, { kind: "model" }>): string {
  const { model, usage, seconds, callsAtMost = false } = step;
  const { calls, input, output, cost, unknown }: Usage = usage;
  const tokens = `${plural(input, "input token")}, ${plural(output, "output token")}`;
  // Six decimals are the millionths in which the cost is counted.
  const dollars = `${unknown > 0 ? "at most " : ""}$${(cost / 1e6).toFixed(cost === 0 ? 2 : 6)}`;
  const which =
    unknown === calls ? (calls === 1 ? "that call" : "those calls") : plural(unknown, "call");
  const missing = callsAtMost
    ? " It is not known whether the last call was made, so the calls and the cost are upper limits."
    : unknown === 0
      ? ""
      : ` The tokens of ${which} are not known, so the cost is an upper limit.`;
  const known = unknown === calls && calls > 0 ? "tokens not known" : tokens;
  return `${model}, ${callsAtMost ? "at most " : ""}${plural(calls, "call")}, ${known}, ${dollars}, ${seconds.toFixed(1)}\u00a0s.${missing}`;
}

/** What the run cost, or that it used no model. */
function usageView(run: Run) {
  const used = steps(run, "model").at(-1);
  return h(
    "p",
    { class: "usage", "data-testid": "usage" },
    used
      ? [h("strong", {}, "Live model: "), usageText(used)]
      : "This run used no model: the agent is simulated.",
  );
}

/** The plan, what it would purge, and the decision while it waits for one. */
function planView(run: Run, { plan, impact }: Review, world: World, actions: Actions) {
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

  const [asked] = steps(run, "request");
  return [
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
          // The scenario and the text outside the panel can change while the plan waits. It goes
          // below the decision, because a long text above would push the decision out of view.
          asked && h("p", { class: "asked" }, h("strong", {}, "Request: "), `“${asked.text}”`),
        ].filter((view) => view !== undefined)
      : []),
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
    case "model":
      return ["Live model", usageText(step)];
    case "failed":
      return ["No outcome", FAILURES[step.reason]];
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
