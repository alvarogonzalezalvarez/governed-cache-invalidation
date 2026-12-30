import { expect, type Page } from "@playwright/test";
import {
  approve,
  ask,
  CHECKOUT,
  choose,
  failNext,
  FOOTER,
  OLD_NAME,
  outcome,
  panel,
  PRICE,
  reject,
  RENAME,
  retry,
  SIZE_GUIDE,
  test,
  trace,
  UNPLANNED,
  VAT,
} from "./page.ts";

/** The forms of each term. A copy of those of the code, so that a form lost there is missed here. */
const FORMS: Readonly<Record<string, readonly string[]>> = {
  "Blast radius": ["blast radius"],
  Protected: ["protected"],
  Node: ["node", "nodes"],
  "Fresh answer": ["fresh answer", "fresh answers"],
  Refill: ["refill", "refills", "refilled"],
};

/** The visible texts of the panel, heading included, and the names of the terms apart. */
const read = (page: Page) =>
  panel(page).evaluate((element) => {
    const texts: string[] = [];
    const terms: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { parentElement: parent, textContent } = walker.currentNode;
      // False also inside a closed `details`, except for its `summary`.
      if (!parent?.checkVisibility()) continue;
      (parent.closest("dt") ? terms : texts).push(textContent ?? "");
    }
    // A space between elements, so that two cells of a table are not one word.
    return { text: texts.join(" ").replaceAll(/\s+/g, " "), terms };
  });

/** The terms in view that are not defined once, with the text that uses them. */
async function undefinedTerms(page: Page, state: string): Promise<string[]> {
  const { text, terms } = await read(page);
  for (const term of terms) expect(Object.keys(FORMS), "a term without forms").toContain(term);
  return Object.entries(FORMS).flatMap(([term, forms]) => {
    const used = new RegExp(`.{0,40}\\b(?:${forms.join("|")})\\b.{0,20}`, "i").exec(text);
    const defined = terms.filter((name) => name === term).length;
    if (used ? defined === 1 : defined <= 1) return [];
    return [`${state}: ${term} is defined ${defined} times: “${used?.[0] ?? ""}”`];
  });
}

/** Reads the state as it appears, and again with everything open. */
async function check(page: Page, state: string): Promise<string[]> {
  await expect(trace(page).first()).toBeHidden();
  const closed = await undefinedTerms(page, state);
  for (const summary of await panel(page).locator("summary").all()) await summary.click();
  await expect(panel(page).locator("details:not([open])")).toHaveCount(0);
  await expect(trace(page).first()).toBeVisible();
  return [...closed, ...(await undefinedTerms(page, `${state}, open`))];
}

const LAYERS = [
  ["redis", "Redis failed."],
  ["varnish", "Varnish failed."],
  ["akamai", "Akamai failed."],
] as const;

for (const [name, scenario] of [
  ["product 101", PRICE],
  ["product 103", RENAME],
  ["product 108", OLD_NAME],
  ["product 114", SIZE_GUIDE],
] as const) {
  test(`every term in view is defined, in every state of ${name}`, async ({ page }) => {
    const found: string[] = [];
    await choose(page, scenario);
    found.push(...(await check(page, "waiting")));
    await reject(page).click();
    await expect(outcome(page)).toContainText("You rejected the plan.");
    found.push(...(await check(page, "rejected by the visitor")));

    for (const [layer, heading] of LAYERS) {
      await failNext(page, layer);
      await choose(page, scenario);
      await approve(page).click();
      await expect(outcome(page)).toHaveText(heading);
      found.push(...(await check(page, `${layer} failed`)));
      await retry(page).click();
      await expect(outcome(page)).toContainText("Purged");
      found.push(...(await check(page, `${layer} failed, retried`)));
    }

    await choose(page, scenario);
    await approve(page).click();
    await expect(outcome(page)).toContainText("Purged");
    found.push(...(await check(page, "completed")));
    expect(found).toEqual([]);
  });
}

for (const [scenario, heading] of [
  [VAT, /^Rejected by the policy/],
  [FOOTER, /^Rejected by the policy/],
  [CHECKOUT, /^Rejected by the policy/],
  ...UNPLANNED.map((one) => [one.scenario, one.heading] as const),
] as const) {
  test(`every term in view is defined, without a decision: ${scenario.source}`, async ({
    page,
  }) => {
    await choose(page, scenario, heading);
    expect(await check(page, "chosen")).toEqual([]);
  });
}

for (const [name, scenario, text, heading] of [
  ["with a plan", PRICE, "Product 101 has a new price", /Accepted/],
  ["contradicted by the verification", PRICE, "[nothing]", /^Verification contradicts/],
  ["contradicted by the inspection", OLD_NAME, "[nothing]", /^The inspection contradicts/],
  ["failed", OLD_NAME, "[decline]", /declined the request/],
] as const) {
  test(`every term in view is defined in a live run ${name}`, async ({ page }) => {
    await ask(page, scenario, text, heading);
    expect(await check(page, name)).toEqual([]);
  });
}
