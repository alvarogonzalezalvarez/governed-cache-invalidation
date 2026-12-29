import { expect } from "@playwright/test";
import {
  approve,
  CHECK,
  choose,
  copies,
  expectResult,
  impact,
  inspection,
  OLD_NAME,
  outcome,
  panel,
  PRICE,
  reject,
  SIZE_GUIDE,
  SOME_PRICE,
  test,
  trace,
  UNPLANNED,
} from "./page.ts";

test("the scenarios are in two groups", async ({ page }) => {
  const group = (name: string) => page.getByRole("list", { name }).getByRole("button");
  await expect(group("Something changed")).toHaveCount(6);
  await expect(group("Something looks wrong")).toHaveCount(3);
});

test("an old copy in one node: the report tells the nodes apart, before the plan", async ({
  page,
}) => {
  await choose(page, OLD_NAME);
  await expect(copies(page)).toHaveCount(4);
  await expect(copies(page).filter({ hasText: "Akamai" })).toContainText("Different: name");
  const nodes = copies(page).filter({ hasText: /Varnish node [12]/ });
  await expect(nodes).toHaveCount(2);
  await expect(nodes.filter({ hasText: "Different: name" })).toContainText(
    "Age 2 h 30 min of 12 h, 9 h 30 min left.",
  );
  await expect(nodes.filter({ hasText: "Equal" })).toHaveCount(1);
  await expect(copies(page).filter({ hasText: "Redis" })).toContainText("Equal");

  const conclusion = panel(page).locator(".conclusion");
  await expect(conclusion).toContainText(/The CDN \(Akamai\) and Varnish node [12] are different/);
  const top = async (selector: string) =>
    (await panel(page).locator(selector).boundingBox())?.y ?? Number.NaN;
  expect(await top(".conclusion")).toBeLessThan(await top(".plan"));

  await expect(impact(page).filter({ hasText: "Varnish" })).toContainText("3 of 55");
  await approve(page).click();
  await expect(outcome(page)).toHaveText("Purged and verified: no stale objects.");
  await expectResult(page, ["Redis 3 3 55 0", "Varnish 3 3 55 0", "Akamai 3 3 55 0"]);
});

test("a missing field: the copy that the inspection stored is declared", async ({ page }) => {
  await choose(page, SIZE_GUIDE);
  await expect(copies(page).filter({ hasText: "Incomplete: lacks sizeGuide" })).toHaveCount(4);
  await expect(copies(page).filter({ hasText: "Not cached before." })).toHaveCount(1);
  await expect(inspection(page)).toContainText(/This inspection stored a copy in Varnish node/);
});

test("nothing to purge: the reason is shown and there is nothing to approve", async ({ page }) => {
  await choose(page, CHECK, "No purge needed.");
  await expect(panel(page)).toContainText("Nothing was purged.");
  await expect(approve(page)).toHaveCount(0);
  await expect(reject(page)).toHaveCount(0);
  await expect(copies(page).filter({ hasText: "Equal" })).toHaveCount(4);
});

test("a question: it is the heading and there is nothing to approve", async ({ page }) => {
  await choose(page, SOME_PRICE, "Which product has a new price?");
  await expect(panel(page)).toContainText("Nothing was purged.");
  await expect(approve(page)).toHaveCount(0);
  await expect(reject(page)).toHaveCount(0);
  await expect(inspection(page)).toHaveCount(0);
});

test("a prepared scenario says what happened before, and runs the same twice", async ({ page }) => {
  for (let i = 0; i < 2; i += 1) {
    await choose(page, CHECK, "No purge needed.");
    await expect(inspection(page)).toContainText("Before this run: ");
    const earlier = copies(page).filter({ hasText: "Stored by an earlier inspection." });
    await expect(earlier.filter({ hasText: "Varnish node" })).toHaveCount(2);
    // Newer than that inspection, so its log does not have it.
    await expect(copies(page).filter({ hasText: "Akamai" })).toContainText(
      "Not stored by an inspection.",
    );
    await expect(earlier.filter({ hasText: "Age 2 h of 12 h, 10 h left." })).toHaveCount(2);
  }
  await choose(page, PRICE);
  await expect(panel(page)).not.toContainText("Before this run");
});

test("the footprint, the limits and the terms need no trace", async ({ page }) => {
  for (const [scenario, heading] of [
    [OLD_NAME, /policy/],
    [SIZE_GUIDE, /policy/],
    [CHECK, /No purge/],
  ] as const) {
    await choose(page, scenario, heading);
    await expect(trace(page).first()).toBeHidden();
    await expect(inspection(page).getByText("Other edge servers may hold")).toBeVisible();
    await expect(inspection(page).getByText(/^This inspection stored/)).toBeVisible();
    await expect(inspection(page).getByRole("term")).toHaveText(["Node", "Fresh answer"]);
  }
});

test("the trace of a run without a plan is complete", async ({ page }) => {
  await choose(page, CHECK, "No purge needed.");
  await page.getByText(/^Trace of the run/).click();
  const kinds = await trace(page).evaluateAll((steps) =>
    steps.map((step) => step.getAttribute("data-kind")),
  );
  expect(kinds).toEqual(["request", "inspection", "mcp-call", "no-purge"]);
});

test("the keyboard reaches the outcome of a run without a plan", async ({ page }) => {
  for (const { scenario, heading } of UNPLANNED) {
    await page.getByRole("button", { name: scenario }).focus();
    await page.keyboard.press("Enter");
    await expect(outcome(page)).toHaveText(heading);
    await expect(outcome(page)).toBeFocused();
  }
});
