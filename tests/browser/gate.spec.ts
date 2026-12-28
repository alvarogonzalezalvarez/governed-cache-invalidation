import { expect, test, type Page } from "@playwright/test";

let errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
});

test.afterEach(() => expect(errors).toEqual([]));

const layers = (page: Page) => page.getByRole("region", { name: "Cache layers" });
const approve = (page: Page) => page.getByRole("button", { name: "Approve and execute" });
const send = (page: Page, text: RegExp) => page.getByRole("button", { name: text }).click();

test("approve: the plan is shown, then executed and verified", async ({ page }) => {
  await send(page, /price of product 101/);
  const plan = page.getByRole("region", { name: "2. Review the plan" });
  await expect(plan).toContainText("product:101");
  await expect(plan).toContainText("3 of 55");
  await expect(plan.getByTestId("verdict")).toHaveText("Policy verdict: accepted.");
  await expect(layers(page)).toContainText("price:es:101");

  await approve(page).click();
  await expect(page.getByTestId("verification")).toContainText("no stale objects");
  await expect(layers(page).getByRole("cell", { name: "55" })).toHaveCount(3);
});

test("reject: nothing is purged and the trace says so", async ({ page }) => {
  await send(page, /price of product 101/);
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByRole("status")).toContainText("Nothing was purged");
  await expect(layers(page).getByRole("cell", { name: "55" })).toHaveCount(3);
  await expect(page.locator(".trace li").last()).toHaveText("Approval rejected");
  await expect(approve(page)).toHaveCount(0);
});

test("a plan rejected by the policy offers no approval", async ({ page }) => {
  await send(page, /every Spanish price/);
  await expect(page.getByTestId("verdict")).toHaveText("Policy verdict: rejected.");
  await expect(page.getByRole("region", { name: "2. Review the plan" })).toContainText(
    "blast radius",
  );
  await expect(approve(page)).toHaveCount(0);
});

test("a partial failure is retried without a new approval", async ({ page }) => {
  await page.getByLabel("Simulate a failure").selectOption("varnish");
  await send(page, /price of product 101/);
  await approve(page).click();
  await expect(page.getByRole("status")).toContainText("One layer failed");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByTestId("verification")).toContainText("no stale objects");
});

test("under-purge is reported with its layer, and a new scenario starts clean", async ({
  page,
}) => {
  await send(page, /new name/);
  await approve(page).click();
  await expect(page.getByTestId("verification")).toContainText("Redis (origin): listing:shoes");
  await send(page, /price of product 101/);
  await approve(page).click();
  await expect(layers(page).getByRole("cell", { name: "none" })).toHaveCount(3);
});
