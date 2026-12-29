import { expect } from "@playwright/test";
import {
  approve,
  choose,
  expectResult,
  failNext,
  impact,
  objects,
  outcome,
  panel,
  PRICE,
  reject,
  RENAME,
  retry,
  test,
  trace,
  VAT,
} from "./page.ts";

test("approve: the plan is shown, then executed, verified and refilled", async ({ page }) => {
  await choose(page, PRICE);
  await expect(outcome(page)).toHaveText("Accepted by the policy. Do you approve it?");
  await expect(panel(page).locator(".plan")).toContainText("product:101");
  await expect(impact(page)).toHaveCount(3);
  for (const layer of await impact(page).all()) await expect(layer).toContainText("3 of 55, 5.5%");
  await expect(objects(page).filter({ hasText: "price:es:101" })).toHaveCount(1);

  await approve(page).click();
  await expect(outcome(page)).toHaveText("Purged and verified: no stale objects.");
  await expectResult(page, ["Redis 3 3 55 0", "Varnish 3 3 55 0", "Akamai 3 3 55 0"]);
});

test("reject: nothing is purged and the trace says so", async ({ page }) => {
  await choose(page, PRICE);
  await reject(page).click();
  await expect(outcome(page)).toHaveText("You rejected the plan. Nothing was purged.");
  await expect(panel(page).locator(".verdict")).toHaveText("The policy had accepted this plan.");
  await expect(page.getByTestId("result")).toHaveCount(0);
  await expect(trace(page).last()).toHaveText("Approval rejected");
  await expect(approve(page)).toHaveCount(0);
});

test("a plan rejected by the policy offers no approval", async ({ page }) => {
  await choose(page, VAT);
  await expect(outcome(page)).toHaveText("Rejected by the policy. Nothing was purged.");
  await expect(panel(page).locator(".reasons")).toContainText("Blast radius");
  await expect(approve(page)).toHaveCount(0);
});

test("a partial failure names its layer and is retried without a new approval", async ({
  page,
}) => {
  await failNext(page, "varnish");
  await choose(page, PRICE);
  await approve(page).click();
  await expect(outcome(page)).toHaveText("Varnish failed.");
  await expect(panel(page).locator(".verdict")).toHaveText("The policy had accepted this plan.");
  await expect(panel(page)).toContainText("no refill has run");
  await expectResult(page, ["Redis 3 0 52 0", "Varnish 0 0 55 3", "Akamai 0 0 55 3"]);
  await expect(approve(page)).toHaveCount(0);

  await retry(page).click();
  await expect(outcome(page)).toHaveText("Purged and verified: no stale objects.");
  await expectResult(page, ["Redis 3 3 55 0", "Varnish 3 3 55 0", "Akamai 3 3 55 0"]);
});

test("under-purge is reported with its layer, and with its spread", async ({ page }) => {
  await choose(page, RENAME);
  await approve(page).click();
  await expect(outcome(page)).toHaveText("Purged, but verification found 1 object still stale.");
  await expectResult(page, ["Redis 2 2 55 1", "Varnish 3 3 55 1", "Akamai 3 3 55 1"]);
  await expect(panel(page).locator(".verdict")).toHaveText("The policy had accepted this plan.");
  await expect(page.getByTestId("refill")).toContainText(
    "Redis kept an old copy of “Category listing: shoes”, because its copy there lacks the tag product:103.",
  );
  await expect(page.getByTestId("refill")).toContainText(
    "Varnish and Akamai copied it back from Redis",
  );
  await expect(trace(page).filter({ hasText: "Verification after the purge" })).toContainText(
    "redis stale: listing:shoes; varnish stale: none; akamai stale: none",
  );
});

test("a new scenario starts clean after a rejected plan", async ({ page }) => {
  await choose(page, VAT);
  await choose(page, PRICE);
  for (const layer of await impact(page).all()) await expect(layer).toContainText("3 of 55");
  await approve(page).click();
  await expect(outcome(page)).toHaveText("Purged and verified: no stale objects.");
});

test("the same scenario can run twice", async ({ page }) => {
  await choose(page, PRICE);
  await approve(page).click();
  await expect(page.getByTestId("result")).toBeVisible();
  await choose(page, PRICE);
  await expect(approve(page)).toBeVisible();
  for (const layer of await impact(page).all()) await expect(layer).toContainText("3 of 55");
});

test("choosing another scenario discards an undecided plan", async ({ page }) => {
  await choose(page, PRICE);
  await choose(page, RENAME);
  await expect(panel(page).locator(".plan")).toContainText("product:103");
  await expect(panel(page)).not.toContainText("product:101");
  await expect(impact(page).filter({ hasText: "Akamai" })).toContainText("3 of 55");
});
