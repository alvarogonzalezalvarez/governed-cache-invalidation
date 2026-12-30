import { MAX_TEXT, validText } from "../protocol/live.ts";
import { button, h } from "./dom.ts";

export interface PlannerChoice {
  readonly view: readonly HTMLElement[];
  readonly isLive: () => boolean;
  /** Goes back to the simulated model. */
  readonly chooseFake: () => void;
  /** Puts the text of a scenario in the editor. */
  readonly fill: (text: string) => void;
  /** While a run waits, no text can be sent. */
  readonly setDisabled: (disabled: boolean) => void;
}

interface Events {
  readonly changed: () => void;
  readonly send: (text: string) => void;
}

/**
 * The simulated model by default, or the live one with the text that it gets. The list of the shop
 * goes next to the text, to help the visitor to name things.
 */
export function plannerChoice(shop: HTMLElement, { changed, send }: Events): PlannerChoice {
  const option = (value: string, label: string) => {
    const input = h("input", { type: "radio", name: "planner", value });
    input.addEventListener("change", update);
    return { input, label: h("label", {}, input, " ", label) };
  };
  const fake = option("fake", "Simulated model");
  const live = option("live", "Live model, Claude Haiku 5.5");
  fake.input.checked = true;

  const text = h("textarea", { id: "text", rows: "3", "aria-describedby": "range problem" });
  const problem = h("p", { id: "problem", class: "problem", role: "alert" });
  const sender = button("Send to the live model", () => {
    const valid = validText(text.value);
    explain(valid === undefined);
    if (valid === undefined) text.focus();
    else send(valid);
  });
  const editor = h(
    "div",
    { class: "editor" },
    h(
      "p",
      { class: "notice" },
      h("strong", {}, "Your text goes to Anthropic, which runs the model."),
      " Do not include personal data.",
    ),
    h("h2", {}, h("label", { for: "text" }, "2. Tell the agent in your own words")),
    text,
    h(
      "p",
      { id: "range", class: "hint" },
      `The agent does not know what you chose in step 1. It gets only this text and what its tools show. Try to say it in another way, leave something out, or get it wrong. From 1 to ${MAX_TEXT} characters.`,
    ),
    shop,
    problem,
    h("p", { class: "actions" }, sender),
  );
  editor.hidden = true;

  function explain(invalid: boolean): void {
    text.setAttribute("aria-invalid", String(invalid));
    problem.textContent = !invalid
      ? ""
      : text.value.trim() === ""
        ? "Nothing was sent: the text is empty."
        : `Nothing was sent: the text has ${text.value.length} characters, and the maximum is ${MAX_TEXT}.`;
  }
  function update(): void {
    editor.hidden = !live.input.checked;
    changed();
  }

  return {
    view: [
      h(
        "fieldset",
        { class: "planner" },
        h("legend", {}, "Model that plans"),
        fake.label,
        live.label,
      ),
      editor,
    ],
    isLive: () => live.input.checked,
    chooseFake: () => {
      fake.input.checked = true;
      update();
    },
    fill: (value) => {
      text.value = value;
      explain(false);
    },
    setDisabled: (disabled) => {
      sender.disabled = disabled;
    },
  };
}
