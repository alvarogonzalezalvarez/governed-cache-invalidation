import { LAYER_ORDER, type LayerName } from "../domain/layers.ts";
import { REQUESTS } from "../domain/requests.ts";
import { button, h } from "./dom.ts";
import { Session, type RunStatus } from "./session.ts";
import { LAYER_NAMES, layersView, planView, traceView } from "./views.ts";

const STATUS: Readonly<Record<RunStatus, string>> = {
  "awaiting-approval": "Waiting for your decision. Nothing has been purged.",
  blocked: "Blocked by the policy. Approval is not offered and nothing was purged.",
  declined: "You rejected the plan. Nothing was purged.",
  outdated: "The layers changed after the plan was made. Send the request again for a new plan.",
  "partial-failure": "One layer failed. You can retry without approving again.",
  completed: "Executed. Check the verification below.",
};

export function mount(root: Element): void {
  const session = new Session();
  let failing: LayerName | "" = "";
  let busy = false;
  let error = "";

  const act = (action: () => void) => (): void => {
    action();
    render();
  };

  const render = (): void => {
    const run = session.run;
    const pending = run?.status === "awaiting-approval" || run?.status === "partial-failure";
    const fault = (): LayerName | undefined => failing || undefined;
    const send = (id: string) => (): void => {
      busy = true;
      error = "";
      render();
      void session
        .start(id)
        .catch((reason: unknown) => {
          error = `No plan was made: ${String(reason)}`;
        })
        .finally(() => {
          busy = false;
          render();
        });
    };

    const select = h(
      "select",
      { id: "failing" },
      h("option", { value: "" }, "No failure"),
      LAYER_ORDER.map((layer) => h("option", { value: layer }, LAYER_NAMES[layer])),
    );
    select.value = failing;
    select.addEventListener("change", () => {
      failing = LAYER_ORDER.find((layer) => layer === select.value) ?? "";
    });

    const stale = run?.trace.findLast((step) => step.kind === "verification");

    root.replaceChildren(
      h("h1", {}, "Governed cache invalidation"),
      h(
        "p",
        {},
        "An agent proposes which tags to purge. A deterministic policy checks the plan, you approve it, and only then an executor purges three cache layers. The agent has no tool that can purge. The shop, the caches and the model are simulated, and everything runs in your browser.",
      ),
      h(
        "section",
        { "aria-labelledby": "requests" },
        h("h2", { id: "requests" }, "1. Choose a change to the shop"),
        h(
          "ul",
          { class: "requests" },
          REQUESTS.map((request) =>
            h("li", {}, button(request.text, send(request.id), pending || busy)),
          ),
        ),
        h("label", { for: "failing" }, "Simulate a failure on the next execution: "),
        select,
        " ",
        button(
          "Reset shop and caches",
          act(() => session.reset()),
          busy,
        ),
      ),
      h(
        "section",
        { "aria-labelledby": "layers" },
        h("h2", { id: "layers" }, "Cache layers"),
        layersView(session.world),
      ),
      h("p", { role: "status", class: "status" }, error || (run ? STATUS[run.status] : "")),
      ...(run
        ? [
            h(
              "section",
              { "aria-labelledby": "plan" },
              h("h2", { id: "plan" }, "2. Review the plan"),
              planView(run.review),
              run.status === "awaiting-approval" &&
                h(
                  "p",
                  { class: "actions" },
                  button(
                    "Approve and execute",
                    act(() => {
                      session.approve(fault());
                      failing = "";
                    }),
                  ),
                  button(
                    "Reject",
                    act(() => session.decline()),
                  ),
                ),
              run.status === "partial-failure" &&
                h(
                  "p",
                  { class: "actions" },
                  button(
                    "Retry",
                    act(() => {
                      session.retry(fault());
                      failing = "";
                    }),
                  ),
                ),
            ),
            h(
              "section",
              { "aria-labelledby": "trace" },
              h("h2", { id: "trace" }, "3. Trace"),
              stale &&
                h(
                  "p",
                  { "data-testid": "verification" },
                  LAYER_ORDER.every((layer) => stale.stale[layer].length === 0)
                    ? "Verification: no stale objects in any layer."
                    : `Verification: stale objects in ${LAYER_ORDER.filter(
                        (layer) => stale.stale[layer].length,
                      )
                        .map((layer) => `${LAYER_NAMES[layer]}: ${stale.stale[layer].join(", ")}`)
                        .join("; ")}.`,
                ),
              traceView(run.trace),
            ),
          ]
        : []),
    );
  };

  render();
}
