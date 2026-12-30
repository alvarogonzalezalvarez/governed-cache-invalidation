import { expect, test as base, type Locator, type Page } from "@playwright/test";

/** Opens the demo, and fails a test that leaves an error in the page. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/");
    await use(page);
    expect(errors).toEqual([]);
  },
});

export const PRICE = /price of product 101/;
export const RENAME = /new name/;
export const VAT = /every Spanish price/;
export const FOOTER = /legal footer/;
export const CHECKOUT = /checkout page/;
export const OLD_NAME = /still shows the old name/;
export const SIZE_GUIDE = /new size guide/;
/** Scenarios that end in a plan. */
export const SCENARIOS = [PRICE, RENAME, VAT, FOOTER, CHECKOUT, OLD_NAME, SIZE_GUIDE];
export const CHECK = /out of date/;
export const SOME_PRICE = /^A product has a new price/;
/** Scenarios that end without one, and what their heading says. */
export const UNPLANNED = [
  { scenario: CHECK, heading: "No purge needed. Every copy equals the fresh answer." },
  { scenario: SOME_PRICE, heading: "Which product has a new price?" },
] as const;

export const SIZES = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];

export const panel = (page: Page) => page.getByRole("region", { name: "Run" });
export const outcome = (page: Page) => panel(page).getByRole("heading", { level: 2 });
export const approve = (page: Page) => page.getByRole("button", { name: "Approve and purge" });
export const reject = (page: Page) => page.getByRole("button", { name: "Reject" });
export const retry = (page: Page) => page.getByRole("button", { name: "Retry" });
export const impact = (page: Page) => page.getByTestId("impact").getByRole("listitem");
export const objects = (page: Page) => panel(page).locator(".objects li");
export const trace = (page: Page) => panel(page).locator(".trace li");
export const failNext = (page: Page, layer: string) =>
  page.getByLabel("Make a layer fail once").selectOption(layer);

export const inspection = (page: Page) =>
  panel(page).getByRole("region", { name: /^Inspection of/ });
export const copies = (page: Page) => inspection(page).locator(".copies > li");

/** The control below the summary of the current inspection, and the report that it opens. */
export const control = (page: Page) => inspection(page).locator(".report > summary");
export const report = (page: Page) => inspection(page).locator(".report > .body");
export async function openReport(page: Page): Promise<void> {
  await expect(report(page)).toBeHidden();
  await control(page).click();
  await expect(report(page)).toBeVisible();
}

/** Chooses a scenario and waits for its plan, or for the given heading. */
export async function choose(
  page: Page,
  text: RegExp,
  heading: RegExp | string = /policy/,
): Promise<void> {
  const scenario = page.getByRole("button", { name: text });
  // Marks what the panel shows now, so that the plan of a previous run cannot pass for the new one.
  const previous = panel(page).locator("[data-previous]");
  await panel(page)
    .locator(".content > *")
    .evaluateAll((all) => all.forEach((element) => element.setAttribute("data-previous", "")));
  await scenario.click();
  await expect(scenario).toHaveAttribute("aria-pressed", "true");
  await expect(previous).toHaveCount(0);
  await expect(outcome(page)).toContainText(heading);
}

/** The whole element is inside the window, without scrolling first. */
export const expectVisible = (element: Locator) => expect(element).toBeInViewport({ ratio: 1 });

/** Rows of the result: purged, refilled, held and stale, by cache. */
export async function expectResult(page: Page, rows: readonly string[]): Promise<void> {
  const cells = page.getByTestId("result").locator("tbody tr");
  await expect(cells).toHaveCount(3);
  expect(
    await cells.evaluateAll((all) =>
      all.map((row) => [...row.children].map((cell) => cell.textContent).join(" ")),
    ),
  ).toEqual(rows);
}

export const LIVE = "Live model, Claude Haiku 5.5";
export const PLANNING = "The live model is planning…";
export const live = (page: Page) => page.getByRole("radio", { name: LIVE });
export const fake = (page: Page) => page.getByRole("radio", { name: "Simulated model" });
export const request = (page: Page) =>
  page.getByRole("textbox", { name: "2. Tell the agent in your own words" });
export const send = (page: Page) => page.getByRole("button", { name: "Send to the live model" });
export const useFake = (page: Page) =>
  page.getByRole("button", { name: "Run it with the simulated model" });
export const usage = (page: Page) => page.getByTestId("usage");
export const shopList = (page: Page) => page.locator(".shop-list");
export const waiting = (page: Page) => page.getByText("The scenarios are disabled while");
export const scenarios = (page: Page) =>
  page.getByRole("region", { name: /Choose/ }).locator(".scenarios button");

/**
 * Sends a text about the scenario to the live model, and waits for the heading. The scripted model
 * of `tests/worker` does what the text says between brackets.
 */
export async function ask(
  page: Page,
  scenario: RegExp,
  text: string,
  heading: RegExp | string,
): Promise<void> {
  await live(page).check();
  await page.getByRole("button", { name: scenario }).click();
  await request(page).fill(text);
  await send(page).click();
  await expect(outcome(page)).toContainText(heading);
}
