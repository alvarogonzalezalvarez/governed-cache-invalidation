import { expect, type Locator, type Page } from "@playwright/test";
import {
  approve,
  CHECK,
  choose,
  control,
  copies,
  expectResult,
  expectVisible,
  failNext,
  impact,
  inspection,
  OLD_NAME,
  openReport,
  outcome,
  panel,
  PRICE,
  reject,
  RENAME,
  report,
  retry,
  SIZE_GUIDE,
  SIZES,
  SOME_PRICE,
  test,
  trace,
  UNPLANNED,
} from "./page.ts";

/** What happened before the run. */
const beforeRun = (page: Page) =>
  panel(page)
    .getByRole("paragraph")
    .filter({ hasText: /^Before this run: / });

/** The whole panel says it once, in view or not. */
const expectBeforeOnce = async (page: Page) =>
  expect((await panel(page).textContent())?.match(/Before this run/g)).toHaveLength(1);

test("the scenarios are in two groups", async ({ page }) => {
  const group = (name: string) => page.getByRole("list", { name }).getByRole("button");
  await expect(group("Something changed")).toHaveCount(6);
  await expect(group("Something looks wrong")).toHaveCount(3);
});

test("an old copy in one node: the report tells the nodes apart, before the plan", async ({
  page,
}) => {
  await choose(page, OLD_NAME);
  await openReport(page);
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
  await openReport(page);
  await expect(copies(page).filter({ hasText: "Incomplete: lacks sizeGuide" })).toHaveCount(4);
  await expect(copies(page).filter({ hasText: "Not cached before." })).toHaveCount(1);
  await expect(inspection(page)).toContainText(/This inspection stored a copy in Varnish node/);
});

test("nothing to purge: the reason is shown and there is nothing to approve", async ({ page }) => {
  await choose(page, CHECK, "No purge needed.");
  await expect(panel(page)).toContainText("Nothing was purged.");
  await expect(approve(page)).toHaveCount(0);
  await expect(reject(page)).toHaveCount(0);
  await openReport(page);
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
    await expect(beforeRun(page)).toBeVisible();
    await openReport(page);
    await expect(inspection(page)).toContainText("Before this run: ");
    await expectBeforeOnce(page);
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
  for (const [scenario, heading, others] of [
    [OLD_NAME, /policy/, ["Blast radius"]],
    [SIZE_GUIDE, /policy/, ["Blast radius"]],
    [CHECK, /No purge/, []],
  ] as const) {
    await choose(page, scenario, heading);
    await expect(trace(page).first()).toBeHidden();
    await expect(inspection(page).getByText("Other edge servers may hold")).toBeHidden();
    await expect(control(page).getByText(/^Show the inspection: .* and limits$/)).toBeVisible();
    await openReport(page);
    await expect(inspection(page).getByText("Other edge servers may hold")).toBeVisible();
    await expect(inspection(page).getByText(/^This inspection stored/)).toBeVisible();
    await expect(trace(page).first()).toBeHidden();
    await expect(panel(page).getByRole("term")).toHaveText([...others, "Node", "Fresh answer"]);
    await expect(inspection(page).getByRole("term")).toHaveCount(0);
  }
});

test("the trace of a run without a plan is complete", async ({ page }) => {
  await choose(page, CHECK, "No purge needed.");
  await page.getByText(/^Trace of the run/).click();
  const kinds = await trace(page).evaluateAll((steps) =>
    steps.map((step) => step.getAttribute("data-kind")),
  );
  expect(kinds).toEqual(["request", "inspection", "mcp-call", "verification", "no-purge"]);
});

test("the keyboard reaches the outcome of a run without a plan", async ({ page }) => {
  for (const { scenario, heading } of UNPLANNED) {
    await page.getByRole("button", { name: scenario }).focus();
    await page.keyboard.press("Enter");
    await expect(outcome(page)).toHaveText(heading);
    await expect(outcome(page)).toBeFocused();
  }
});

/** All are visible, and the page has them in this order. */
async function expectOrder(...elements: Locator[]): Promise<void> {
  const places: number[] = [];
  for (const element of elements) {
    await expect(element).toBeVisible();
    places.push(await element.evaluate((one) => [...document.querySelectorAll("*")].indexOf(one)));
  }
  expect(places).toEqual(places.toSorted((a, b) => a - b));
}

const PARTS = "the inspection: copies, footprint and limits";

/** What the browser tells assistive technology about a control. */
async function exposed(page: Page, selector = ".report > summary") {
  const client = await page.context().newCDPSession(page);
  const { root } = await client.send("DOM.getDocument");
  const { nodeId } = await client.send("DOM.querySelector", {
    nodeId: root.nodeId,
    selector,
  });
  const { nodes } = await client.send("Accessibility.getPartialAXTree", {
    nodeId,
    fetchRelatives: false,
  });
  await client.detach();
  const [node] = nodes;
  const expanded = node?.properties?.find(({ name }) => name === "expanded");
  return { name: String(node?.name?.value), open: Boolean(expanded?.value.value) };
}

const EARLIER = "Inspection before the purge: 2 of 4 cached copies did not match the shop. ";

/** The control of the earlier inspection of product 108: what it shows, its name and its state. */
const expectEarlier = async (page: Page, verb: "Show" | "Hide") => {
  const text = `${EARLIER}${verb} ${PARTS}`;
  // The text that is rendered, whose last part is only for screen readers.
  await expect(summary(page)).toHaveText(`${text} for /es/product/108`, { useInnerText: true });
  const unseen = await summary(page).locator(".unseen").boundingBox();
  expect(unseen?.width).toBeLessThanOrEqual(1);
  expect(await exposed(page, ".previous > summary")).toEqual({
    name: `${text} for /es/product/108`,
    open: verb === "Hide",
  });
};

/** The text of the control that takes room on the screen. */
const visibleText = (page: Page) =>
  control(page).evaluate((summary) =>
    [...summary.children]
      .filter((part) => part.checkVisibility() && part.getBoundingClientRect().width > 1)
      .map((part) => part.textContent)
      .join(""),
  );

const expectControl = async (page: Page, verb: "Show" | "Hide") => {
  expect(await visibleText(page)).toBe(`${verb} ${PARTS}`);
  expect(await exposed(page)).toEqual({
    name: `${verb} ${PARTS} for /es/product/108`,
    open: verb === "Hide",
  });
};

const conclusion = (page: Page) => panel(page).locator(".conclusion");
const summary = (page: Page) => panel(page).getByText("Inspection before the purge");
const chosen = (page: Page) => panel(page).locator(".chosen");
const previous = (page: Page) => panel(page).locator("details.previous");

/** Nothing in the page has the id of another element, and each term is defined once. */
const expectUnique = async (page: Page) => {
  const ids = await page.locator("[id]").evaluateAll((all) => all.map((element) => element.id));
  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  const terms = await page.locator("dt").allTextContents();
  expect(terms).toContain("Node");
  expect(new Set(terms).size).toBe(terms.length);
};

for (const viewport of SIZES) {
  test.describe(`the current inspection goes first, at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("after approving, only the collapsed report tells the old state", async ({ page }) => {
      await choose(page, OLD_NAME);
      await approve(page).click();
      await expect(conclusion(page)).toHaveText(
        "Inspection after the purge: Every copy found equals the fresh answer.",
      );
      await expect(panel(page)).toContainText("The inspection covers this URL only.");
      await expect(panel(page)).toContainText("The verification covers every object");
      await openReport(page);
      await expect(inspection(page).getByRole("heading", { level: 3 })).toHaveText(
        "Inspection of /es/product/108 after the purge",
      );
      await expect(copies(page).filter({ hasText: "Equal" })).toHaveCount(4);

      await expect(previous(page)).not.toHaveAttribute("open");
      // The trace is the record of the whole run, collapsed too.
      const shown = (
        await panel(page)
          .locator(".content > :not(details.previous, details.trace)")
          .allTextContents()
      ).join(" ");
      const old = await previous(page).textContent();
      expect(old).toMatch(/different/i);
      expect(old).toContain("did not reach one of the two Varnish nodes");
      expect(shown).toContain("Every copy found equals");
      expect(shown).not.toMatch(/different/i);
      expect(shown).not.toContain("did not reach");
      await expectUnique(page);
    });

    for (const how of ["pointer", "keyboard"] as const) {
      test(`looking back with the ${how}`, async ({ page }) => {
        await choose(page, OLD_NAME);
        await approve(page).click();
        const body = previous(page).locator(".inspection");
        await expect(body).toBeHidden();
        if (how === "pointer") {
          await summary(page).click();
        } else {
          await summary(page).focus();
          await page.keyboard.press("Enter");
        }
        await expect(body).toBeVisible();
        await expect(body).toContainText(/The CDN \(Akamai\) and Varnish node [12] are different/);
        await expect(body.locator(".copies > li")).toHaveCount(4);
        await expect(body.locator(".copies > li", { hasText: "Different: name" })).toHaveCount(2);
        await expect(body).toContainText("Before this run: Product 108 got a new name");
        await expect(body).toContainText("What the inspection changed");
        await expect(body).toContainText("What it cannot know");
        await expectUnique(page);
      });
    }

    test("a stale object that the request does not name is explained", async ({ page }) => {
      await choose(page, RENAME);
      await expect(inspection(page)).toHaveCount(0);
      await approve(page).click();
      await expect(outcome(page)).toHaveText(
        "Purged, but verification found 1 object still stale.",
      );
      await expectVisible(outcome(page));
      await expect(conclusion(page)).toHaveText(
        /^Inspection of \/es\/category\/shoes after the purge: .* are different/,
      );
      await expectVisible(conclusion(page));
      await expect(chosen(page)).toHaveText(
        "This object was inspected because the refill spread its old copy from Redis, which lacks the tag product:103.",
      );
      await expect(panel(page)).not.toContainText("other stale object");
      await expect(panel(page)).toContainText("The inspection covers this URL only.");
      await openReport(page);
      await expect(inspection(page).getByRole("heading", { level: 3 })).toHaveText(
        "Inspection of /es/category/shoes after the purge",
      );
      await expect(copies(page).filter({ hasText: "Different: " })).toHaveCount(4);
      const tags = (layer: string) => copies(page).filter({ hasText: layer }).locator(".tags");
      await expect(tags("Akamai")).toContainText("product:103");
      await expect(tags("Redis")).toContainText("product:102");
      await expect(tags("Redis")).not.toContainText("product:103");
      await expect(previous(page)).toHaveCount(0);
      await expectUnique(page);
    });

    test("the panel keeps one order before and after approving", async ({ page }) => {
      const traceTitle = page.getByText(/^Trace of the run/);
      await choose(page, OLD_NAME);
      await expectOrder(
        outcome(page),
        conclusion(page),
        control(page),
        panel(page).locator(".plan"),
        page.getByTestId("impact"),
        approve(page),
        reject(page),
        panel(page).locator("dl"),
        traceTitle,
      );
      await expect(page.getByTestId("result")).toHaveCount(0);
      await approve(page).click();
      await expectOrder(
        outcome(page),
        conclusion(page),
        control(page),
        panel(page).locator(".scope"),
        summary(page),
        panel(page).locator(".plan"),
        page.getByTestId("result"),
        page.getByTestId("refill"),
        panel(page).locator("dl"),
        traceTitle,
      );
    });

    test("without an inspection, the plan follows the outcome", async ({ page }) => {
      await choose(page, PRICE);
      await approve(page).click();
      await expectOrder(
        outcome(page),
        panel(page).locator(".plan"),
        page.getByTestId("result"),
        page.getByText(/^Trace of the run/),
      );
      await expect(conclusion(page)).toHaveCount(0);
      await expect(panel(page).locator(".report")).toHaveCount(0);
    });

    test("without a plan, the inspection follows the explanation", async ({ page }) => {
      await choose(page, CHECK, "No purge needed.");
      await expectOrder(
        outcome(page),
        panel(page).locator(".answer"),
        conclusion(page),
        control(page),
        page.getByText(/^Trace of the run/),
      );
    });

    for (const how of ["pointer", "keyboard"] as const) {
      test(`the report opens and closes in place with the ${how}`, async ({ page }) => {
        const use = () =>
          how === "pointer" ? control(page).click() : page.keyboard.press("Enter");
        const scroll = () => page.evaluate(() => window.scrollY);
        await choose(page, OLD_NAME);
        await expectVisible(control(page));
        if (how === "keyboard") await control(page).focus();
        const before = await scroll();
        await expect(report(page)).toBeHidden();
        await expectControl(page, "Show");

        await use();
        await expect(report(page)).toBeVisible();
        await expectControl(page, "Hide");
        await expect(control(page)).toBeFocused();
        expect(await scroll()).toBe(before);
        await expectOrder(control(page), report(page), panel(page).locator(".plan"));

        await use();
        await expect(report(page)).toBeHidden();
        await expectControl(page, "Show");
        await expect(control(page)).toBeFocused();
        expect(await scroll()).toBe(before);
      });
    }

    test("a report that was open is closed after approving", async ({ page }) => {
      await choose(page, OLD_NAME);
      await openReport(page);
      await approve(page).click();
      await expect(conclusion(page)).toContainText("Inspection after the purge");
      await expect(report(page)).toBeHidden();
      await expectControl(page, "Show");
    });

    test("the cause is in view with the report closed", async ({ page }) => {
      await choose(page, RENAME);
      await approve(page).click();
      await expect(report(page)).toBeHidden();
      await expectVisible(chosen(page));
      await expect(page.getByTestId("refill")).toContainText(
        "because its copy there lacks the tag product:103",
      );
    });

    test("nothing else is inspected when nothing is stale", async ({ page }) => {
      for (const [scenario, reports] of [
        [PRICE, 0],
        [OLD_NAME, 1],
      ] as const) {
        await choose(page, scenario);
        await approve(page).click();
        await expect(outcome(page)).toHaveText("Purged and verified: no stale objects.");
        await expectVisible(outcome(page));
        await expect(inspection(page)).toHaveCount(reports);
        await expect(conclusion(page)).toHaveCount(reports);
        await expect(chosen(page)).toHaveCount(0);
      }
    });

    test("a partial failure keeps the first inspection until the retry", async ({ page }) => {
      await failNext(page, "varnish");
      await choose(page, OLD_NAME);
      await approve(page).click();
      await expect(outcome(page)).toHaveText("Varnish failed.");
      await expect(conclusion(page)).toContainText(/^Inspection before planning: The CDN/);
      await expect(previous(page)).toHaveCount(0);
      await retry(page).click();
      await expect(conclusion(page)).toContainText(/^Inspection after the purge: Every copy/);
      await expectVisible(outcome(page));
    });
  });
}

const expectAbove = async (page: Page) => {
  await expectOrder(outcome(page), beforeRun(page), conclusion(page), control(page));
  await expectBeforeOnce(page);
};

for (const viewport of SIZES) {
  test.describe(`the starting point, at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    for (const [name, scenario, heading] of [
      ["108", OLD_NAME, /policy/],
      ["114", SIZE_GUIDE, /policy/],
      ["120", CHECK, /^No purge needed/],
    ] as const) {
      test(`is above the summary before a decision: product ${name}`, async ({ page }) => {
        await choose(page, scenario, heading);
        await expect(report(page)).toBeHidden();
        await expectAbove(page);
        await openReport(page);
        await expectAbove(page);
      });
    }

    test("leaves the verdict, the tags and the decision in view", async ({ page }) => {
      for (const scenario of [OLD_NAME, SIZE_GUIDE]) {
        await choose(page, scenario);
        await expectVisible(outcome(page));
        await expectVisible(beforeRun(page));
        await expectVisible(panel(page).locator(".plan"));
        await expectVisible(approve(page));
        await expectVisible(reject(page));
      }
    });

    test("is in view with the inspection when there is no plan", async ({ page }) => {
      await choose(page, CHECK, "No purge needed.");
      await expectVisible(outcome(page));
      await expectVisible(panel(page).locator(".answer"));
      await expectVisible(beforeRun(page));
      await expectVisible(conclusion(page));
      await expectVisible(control(page));
    });

    test("is only in the collapsed inspection after a purge", async ({ page }) => {
      const expectCollapsed = async () => {
        await expect(outcome(page)).toContainText("Purged and verified");
        await expectBeforeOnce(page);
        await expect(beforeRun(page)).toBeHidden();
        await summary(page).click();
        await expect(previous(page).getByText("Before this run: ")).toBeVisible();
        await expect(beforeRun(page)).toBeVisible();
        await expectBeforeOnce(page);
      };
      for (const scenario of [OLD_NAME, SIZE_GUIDE]) {
        await choose(page, scenario);
        await approve(page).click();
        await expectCollapsed();
      }
      await failNext(page, "varnish");
      await choose(page, OLD_NAME);
      await approve(page).click();
      await retry(page).click();
      await expectCollapsed();
    });

    test("stays above the summary when nothing was purged", async ({ page }) => {
      await choose(page, OLD_NAME);
      await reject(page).click();
      await expect(outcome(page)).toContainText("You rejected the plan.");
      await expectAbove(page);
    });

    test("stays above the summary after a partial failure", async ({ page }) => {
      for (const [layer, heading] of [
        ["redis", "Redis failed."],
        ["varnish", "Varnish failed."],
        ["akamai", "Akamai failed."],
      ] as const) {
        await failNext(page, layer);
        await choose(page, OLD_NAME);
        await approve(page).click();
        await expect(outcome(page)).toHaveText(heading);
        await expect(conclusion(page)).toContainText("Inspection before planning: ");
        await expectAbove(page);
      }
    });

    test("has its place in the order of the panel", async ({ page }) => {
      const traceTitle = page.getByText(/^Trace of the run/);
      await choose(page, OLD_NAME);
      await expectOrder(
        outcome(page),
        beforeRun(page),
        conclusion(page),
        control(page),
        panel(page).locator(".plan"),
        page.getByTestId("impact"),
        approve(page),
        reject(page),
        traceTitle,
      );
      await choose(page, CHECK, "No purge needed.");
      await expectOrder(
        outcome(page),
        panel(page).locator(".answer"),
        beforeRun(page),
        conclusion(page),
        control(page),
        traceTitle,
      );
    });
  });

  test.describe(`the earlier inspection, at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("says what it hides, closed and open", async ({ page }) => {
      await choose(page, OLD_NAME);
      await approve(page).click();
      await expectEarlier(page, "Show");
      await summary(page).click();
      await expect(previous(page).locator(".inspection")).toBeVisible();
      await expectEarlier(page, "Hide");
      await summary(page).click();
      await expectEarlier(page, "Show");
    });

    test("has a control with a name of its own", async ({ page }) => {
      await choose(page, OLD_NAME);
      await approve(page).click();
      const { name } = await exposed(page, ".previous > summary");
      expect(name).toBe(`${EARLIER}Show ${PARTS} for /es/product/108`);
      expect((await exposed(page)).name).toBe(`Show ${PARTS} for /es/product/108`);
      // No other control of the page has it.
      const others = await page
        .locator("button, select, a, summary")
        .evaluateAll((all) => all.map((element) => element.textContent));
      expect(new Set(others).size).toBe(others.length);
    });

    test("opens with the keyboard in place", async ({ page }) => {
      const scroll = () => page.evaluate(() => window.scrollY);
      await choose(page, OLD_NAME);
      await approve(page).click();
      await summary(page).focus();
      const before = await scroll();
      await expectEarlier(page, "Show");
      await page.keyboard.press("Enter");
      await expect(previous(page).locator(".inspection")).toBeVisible();
      await expect(summary(page)).toBeFocused();
      await expectEarlier(page, "Hide");
      expect(await scroll()).toBe(before);
    });
  });
}

test("the title of the collapsed report counts the copies that did not match", async ({ page }) => {
  for (const [scenario, count, url] of [
    [OLD_NAME, "2 of 4", "/es/product/108"],
    [SIZE_GUIDE, "3 of 3", "/es/product/114"],
  ] as const) {
    await choose(page, scenario);
    await approve(page).click();
    await expect(previous(page).locator("summary")).toHaveText(
      `Inspection before the purge: ${count} cached copies did not match the shop. Show ${PARTS} for ${url}`,
      { useInnerText: true },
    );
  }
});

test("the trace tells the two inspections apart", async ({ page }) => {
  await choose(page, SIZE_GUIDE);
  await approve(page).click();
  await page.getByText(/^Trace of the run/).click();
  await expect(trace(page).filter({ hasText: /^Inspection/ })).toHaveText([
    /^Inspection before the plan .*incomplete/,
    /^Inspection after the refill .*Every copy found equals/,
  ]);
});
