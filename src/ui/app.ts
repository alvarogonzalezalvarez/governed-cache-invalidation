import type { Catalogue } from "../domain/catalogue.ts";
import { LAYER_ORDER } from "../domain/layers.ts";
import { DEFAULT_POLICY } from "../domain/policy.ts";
import { REQUESTS } from "../domain/requests.ts";
import { button, h } from "./dom.ts";
import { Session } from "./session.ts";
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

export function mount(root: Element): void {
  const session = new Session();
  let busy = false;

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

  const showRun = (): void => {
    const { run, world } = session;
    if (!run) return;
    const { tone, title } = outcome(run);
    const actions = {
      approve: act(() => session.approve(takeFailure())),
      decline: act(() => session.decline()),
      retry: act(() => session.retry(takeFailure())),
    };
    show(tone, title, ...panelView(run, world, actions));
    focusOutcome();
  };

  const scenarios = REQUESTS.map((request) => {
    const element = button(request.text, () => {
      if (busy) return;
      busy = true;
      for (const { element: other } of scenarios) {
        other.setAttribute("aria-pressed", String(other === element));
      }
      void session
        .start(request.id)
        .then(showRun, (reason: unknown) => {
          show("bad", "No plan was made", h("p", { role: "alert" }, String(reason)));
          focusOutcome();
        })
        .finally(() => {
          busy = false;
        });
    });
    element.setAttribute("aria-pressed", "false");
    return { element, group: request.url === undefined ? "changed" : "wrong" };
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
        h(
          "p",
          { class: "simulated" },
          "The shop, the caches and the model are simulated. Everything runs in your browser.",
        ),
      ),
    ),
    h(
      "div",
      { class: "wide columns" },
      h(
        "section",
        { class: "choose", "aria-labelledby": "choose" },
        vocabularyView(catalogue),
        h("h2", { id: "choose" }, "Choose a scenario"),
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
