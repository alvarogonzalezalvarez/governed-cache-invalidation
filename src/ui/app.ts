import { createLivePlanner, createProxyConversation } from "../agent/live-planner.ts";
import type { Catalogue } from "../domain/catalogue.ts";
import { LAYER_ORDER } from "../domain/layers.ts";
import { DEFAULT_POLICY } from "../domain/policy.ts";
import { REQUESTS, type DemoRequest } from "../domain/requests.ts";
import { RUN_LIMIT_MS } from "../protocol/live.ts";
import { button, h } from "./dom.ts";
import { plannerChoice } from "./planner-choice.ts";
import { Session } from "./session.ts";
import { shopList } from "./shop-list.ts";
import { LAYER_NAMES, outcome, panelView, startView } from "./views.ts";

/** The steps of every run. The inspector comes before them, only if the request names a page. */
const STEPS = [
  ["Agent", "plans"],
  ["Policy", "checks"],
  ["You", "approve"],
  ["Executor", "purges"],
  ["Verification", "proves"],
] as const;

/** A scenario that looks wrong names a page, which is inspected first. */
const GROUPS = [
  ["changed", "Something changed"],
  ["wrong", "Something looks wrong"],
] as const;

/** The kinds of object in the shop, by the start of their key. */
const KINDS = [
  ["product:", "product pages"],
  ["price:", "Spanish prices"],
  ["listing:", "category listings"],
  ["home", "home page"],
  ["banner:", "sale banner"],
  ["checkout", "checkout page"],
] as const;

function shopView(catalogue: Catalogue) {
  const keys = [...catalogue.keys()];
  return h(
    "section",
    { class: "shop", "aria-labelledby": "shop" },
    h("h2", { id: "shop" }, `The ${keys.length} objects of the shop`),
    h(
      "ul",
      { class: "kinds" },
      KINDS.map(([prefix, name]) => {
        const count = keys.filter((key) => key.startsWith(prefix)).length;
        return h("li", {}, h("strong", {}, String(count)), ` ${name}`);
      }),
    ),
  );
}

const define = (term: string, definition: string) =>
  h("div", {}, h("dt", {}, term), " ", h("dd", {}, definition));

/** The two words that the scenarios need, before the first of them. */
function vocabularyView(catalogue: Catalogue) {
  return h(
    "div",
    { class: "vocabulary" },
    h(
      "p",
      {},
      `${catalogue.size} objects, each copied in three caches so that the shop answers fast.`,
    ),
    h(
      "dl",
      {},
      define(
        "Tag",
        "A label that cached objects share, so that one purge removes every object that carries it.",
      ),
      define("Stale", "A cached copy that is older than the current content of the shop."),
    ),
  );
}

/** What is simulated, and what leaves the browser when the live model has a part in the page. */
const WHERE = {
  fake: "The shop and the caches are simulated, and so is the model unless you choose the live one. Everything runs in your browser.",
  live: "The shop and the caches are simulated. They, the tools, the policy, the approval, the purge and the verification run in your browser. The text of the request and the results of the tools that the agent calls are sent to Anthropic, where the model runs.",
} as const;

/** A scenario is the whole request of the simulated model, and only what happened for the live one. */
const TITLES = {
  fake: "Choose a scenario",
  live: "1. Choose what happened in the shop",
} as const;

export function mount(root: Element): void {
  const [first] = REQUESTS;
  if (!first) throw new Error("There are no scenarios.");
  const session = new Session(undefined, {
    planner: createLivePlanner(createProxyConversation()),
    limit: RUN_LIMIT_MS,
  });
  let busy = false;
  /** The scenario that is marked, and the one of the run in the panel. */
  let chosen: DemoRequest = first;
  let started: DemoRequest = first;

  const failing = h(
    "select",
    { id: "failing" },
    h("option", { value: "" }, "No layer"),
    LAYER_ORDER.map((layer) => h("option", { value: layer }, LAYER_NAMES[layer])),
  );

  const heading = h("h2", { tabindex: "-1" });
  const content = h("div", { class: "content" });
  const panel = h("section", { class: "panel", "aria-label": "Run" }, heading, content);
  // Set here and not in the markup: the Content-Security-Policy blocks style attributes.
  panel.style.setProperty("--limit", `${DEFAULT_POLICY.maxBlastRadius * 100}%`);

  const show = (tone: string, title: string, ...children: Parameters<Element["append"]>): void => {
    panel.dataset["tone"] = tone;
    heading.textContent = title;
    content.replaceChildren(...children);
  };
  /** Takes the visitor to the outcome, by keyboard and on a small screen too. */
  const focusOutcome = (): void => {
    heading.focus({ preventScroll: true });
    const { top, bottom } = panel.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) panel.scrollIntoView({ block: "start" });
  };

  /** The simulated failure applies to one execution only. */
  const takeFailure = () => {
    const layer = LAYER_ORDER.find((name) => name === failing.value);
    failing.value = "";
    return layer;
  };

  const act = (action: () => void) => (): void => {
    action();
    showRun();
  };

  const where = h("p", { class: "simulated" }, WHERE.fake);
  /** A live run stays in the panel after the visitor goes back to the simulated model. */
  const tellWhere = (): void => {
    where.textContent = planner.isLive() || session.run?.live ? WHERE.live : WHERE.fake;
  };

  const showRun = (): void => {
    const { run, world } = session;
    if (!run) return;
    tellWhere();
    const { tone, title } = outcome(run);
    const actions = {
      approve: act(() => session.approve(takeFailure())),
      decline: act(() => session.decline()),
      retry: act(() => session.retry(takeFailure())),
      useFake: () => {
        planner.chooseFake();
        // The visitor may have marked another one since the run started.
        choose(started);
        start(started);
      },
    };
    show(tone, title, ...panelView(run, world, actions));
    focusOutcome();
  };

  const choosing = h("h2", { id: "choose" }, TITLES.fake);
  const waiting = h(
    "p",
    { class: "waiting" },
    "The scenarios are disabled while the live model plans. They wait for its answer.",
  );
  waiting.hidden = true;
  /** Shows the wait. The flag is what stops a second run, also of the simulated model. */
  const setWaiting = (waits: boolean): void => {
    for (const { element } of scenarios) element.disabled = waits;
    planner.setDisabled(waits);
    waiting.hidden = !waits;
  };

  const mark = (request: DemoRequest): void => {
    chosen = request;
    for (const { element, request: other } of scenarios) {
      element.setAttribute("aria-pressed", String(other === request));
    }
  };
  /** Marks the scenario, whose text the live model gets unless the visitor edits it. */
  const choose = (request: DemoRequest): void => {
    // The simulated model does not use the text, so running the same scenario on it keeps the edits.
    if (request !== chosen || planner.isLive()) planner.fill(request.text);
    mark(request);
  };

  /** With a text, the live model plans. */
  const start = (request: DemoRequest, text?: string): void => {
    if (busy) return;
    busy = true;
    started = request;
    const ended = session.start(request.id, text);
    if (text !== undefined) {
      setWaiting(true);
      showRun();
    }
    void ended
      .finally(() => {
        busy = false;
        setWaiting(false);
      })
      .then(showRun, (reason: unknown) => {
        tellWhere();
        show("bad", "No plan was made", h("p", { role: "alert" }, String(reason)));
        focusOutcome();
      });
  };

  const planner = plannerChoice(shopList(session.world.catalogue), {
    changed: () => {
      choosing.textContent = planner.isLive() ? TITLES.live : TITLES.fake;
      if (planner.isLive()) mark(chosen);
      tellWhere();
    },
    send: (text) => start(chosen, text),
  });
  planner.fill(first.text);

  const scenarios = REQUESTS.map((request) => {
    const element = button(request.text, () => {
      if (busy) return;
      choose(request);
      if (!planner.isLive()) start(request);
    });
    element.setAttribute("aria-pressed", "false");
    return { element, request, group: request.url === undefined ? "changed" : "wrong" };
  });

  const { catalogue, layers } = session.world;
  show("idle", "Every cached copy is fresh", ...startView(layers));

  root.replaceChildren(
    h(
      "header",
      {},
      h(
        "div",
        { class: "wide" },
        h("h1", {}, "Governed cache invalidation"),
        h(
          "p",
          { class: "thesis" },
          "When a shop changes, old copies survive in its caches. An agent plans what to purge, a fixed policy checks the plan, and a human approves it. Only then are the caches purged. The agent has no tool that can purge.",
        ),
        h(
          "ol",
          { class: "steps", "aria-label": "How a run works" },
          h(
            "li",
            {},
            h(
              "span",
              { class: "branch" },
              h("strong", {}, "Inspector"),
              " diagnoses, if the request names a page",
            ),
          ),
          STEPS.map(([who, does]) => h("li", {}, h("strong", {}, who), ` ${does}`)),
        ),
        where,
      ),
    ),
    h(
      "div",
      { class: "wide columns" },
      h(
        "section",
        { class: "choose", "aria-labelledby": "choose" },
        vocabularyView(catalogue),
        choosing,
        waiting,
        GROUPS.map(([group, title]) => [
          h("h3", { id: group }, title),
          h(
            "ul",
            { class: "scenarios", "aria-labelledby": group },
            scenarios
              .filter((scenario) => scenario.group === group)
              .map(({ element }) => h("li", {}, element)),
          ),
        ]).flat(),
        ...planner.view,
        h(
          "p",
          { class: "option" },
          h("label", { for: "failing" }, "Make a layer fail once:"),
          " ",
          failing,
        ),
      ),
      panel,
      shopView(catalogue),
    ),
  );
}
