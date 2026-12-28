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
export const SCENARIOS = [PRICE, RENAME, VAT, FOOTER, CHECKOUT];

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

/** Chooses a scenario and waits for its plan. */
export async function choose(page: Page, text: RegExp): Promise<void> {
  const scenario = page.getByRole("button", { name: text });
  // Marks what the panel shows now, so that the plan of a previous run cannot pass for the new one.
  const previous = panel(page).locator("[data-previous]");
  await panel(page)
    .locator(".content > *")
    .evaluateAll((all) => all.forEach((element) => element.setAttribute("data-previous", "")));
  await scenario.click();
  await expect(scenario).toHaveAttribute("aria-pressed", "true");
  await expect(previous).toHaveCount(0);
  await expect(outcome(page)).toContainText(/policy/);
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
