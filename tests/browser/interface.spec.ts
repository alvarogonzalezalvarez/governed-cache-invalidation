import { expect, type Locator, type Page } from "@playwright/test";
import {
  approve,
  ask,
  CHECK,
  CHECKOUT,
  choose,
  expectVisible,
  failNext,
  FOOTER,
  impact,
  live,
  objects,
  OLD_NAME,
  openReport,
  outcome,
  panel,
  PLANNING,
  PRICE,
  reject,
  RENAME,
  request,
  retry,
  SCENARIOS,
  send,
  SIZE_GUIDE,
  SIZES,
  SOME_PRICE,
  test,
  trace,
  UNPLANNED,
  VAT,
} from "./page.ts";

/** Every state of a run, for the checks that hold in all of them. */
const STATES: Readonly<Record<string, (page: Page) => Promise<void>>> = {
  start: (page) => expect(outcome(page)).toBeVisible(),
  accepted: (page) => choose(page, PRICE),
  "accepted with drift": (page) => choose(page, RENAME),
  declined: async (page) => {
    await choose(page, PRICE);
    await reject(page).click();
  },
  "rejected by blast radius": async (page) => {
    await choose(page, VAT);
    await page.getByText("52 affected objects").click();
  },
  "rejected by two rules": (page) => choose(page, FOOTER),
  "rejected by a protected tag": (page) => choose(page, CHECKOUT),
  "partial failure": async (page) => {
    await failNext(page, "redis");
    await choose(page, PRICE);
    await approve(page).click();
  },
  completed: async (page) => {
    await choose(page, PRICE);
    await approve(page).click();
    await page.getByText(/^Trace of the run/).click();
  },
  "completed with stale copies, closed": async (page) => {
    await choose(page, RENAME);
    await approve(page).click();
  },
  "completed with stale copies": async (page) => {
    await choose(page, RENAME);
    await approve(page).click();
    await openReport(page);
  },
  "different copies, closed": (page) => choose(page, OLD_NAME),
  "different copies": async (page) => {
    await choose(page, OLD_NAME);
    await openReport(page);
  },
  "incomplete copies, closed": async (page) => {
    await choose(page, SIZE_GUIDE);
    await approve(page).click();
  },
  "incomplete copies": async (page) => {
    await choose(page, SIZE_GUIDE);
    await approve(page).click();
    await openReport(page);
    await page.getByText(/^Trace of the run/).click();
  },
  "incomplete copies, before approving": async (page) => {
    await choose(page, SIZE_GUIDE);
    await openReport(page);
  },
  "cured copies, closed": async (page) => {
    await choose(page, OLD_NAME);
    await approve(page).click();
  },
  "cured copies, with the first report open": async (page) => {
    await choose(page, OLD_NAME);
    await approve(page).click();
    await openReport(page);
    await page.getByText("Inspection before the purge").click();
  },
  "nothing to purge, closed": (page) => choose(page, CHECK, /No purge needed/),
  "nothing to purge": async (page) => {
    await choose(page, CHECK, /No purge needed/);
    await openReport(page);
  },
  question: (page) => choose(page, SOME_PRICE, /Which product/),
  "live model chosen": (page) => live(page).check(),
  "live model chosen, with the list of the shop": async (page) => {
    await live(page).check();
    await page.getByText("What is in the shop", { exact: true }).click();
  },
  "live model, without a text": async (page) => {
    await live(page).check();
    await request(page).fill(" ");
    await send(page).click();
  },
  "live model planning": (page) => ask(page, PRICE, "[hold]", PLANNING),
  "live model planning, with an inspection": async (page) => {
    await ask(page, OLD_NAME, "[hold]", PLANNING);
    await openReport(page);
  },
  "live model, accepted": async (page) => {
    await ask(page, PRICE, "Product 101 has a new price", /Accepted/);
    await page.getByText(/^Trace of the run/).click();
  },
  "live model, cap reached": (page) => ask(page, PRICE, "[budget empty]", /daily cap/),
  "live model, contradicted": (page) => ask(page, PRICE, "[nothing]", /contradicts/),
};

const top = async (element: Locator) => (await element.boundingBox())?.y ?? Number.NaN;

for (const viewport of SIZES) {
  test.describe(`at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("the first view explains the demo and offers a scenario", async ({ page }) => {
      await expectVisible(page.getByText("The agent has no tool that can purge."));
      await expectVisible(
        page.getByText(
          "The shop and the caches are simulated, and so is the model unless you choose the live one.",
        ),
      );
      await expectVisible(page.getByRole("list", { name: "How a run works" }));
      await expectVisible(page.getByRole("button", { name: PRICE }));
    });

    test("the step of the inspector is a branch, before the five fixed ones", async ({ page }) => {
      const steps = page.getByRole("list", { name: "How a run works" }).getByRole("listitem");
      await expect(steps).toHaveText([
        "Inspector diagnoses, if the request names a page",
        "Agent plans",
        "Policy checks",
        "You approve",
        "Executor purges",
        "Verification proves",
      ]);
      await expectVisible(steps.first());
      const borders = await steps.evaluateAll((all) =>
        all.map((step) =>
          [step, ...step.querySelectorAll("*")]
            .map((element) => getComputedStyle(element).borderStyle)
            .filter((style) => style !== "none"),
        ),
      );
      expect(borders).toEqual([["dashed"], [], [], [], [], []]);
    });

    test("the words that the scenarios need come before them, in view", async ({ page }) => {
      const first = page.getByRole("button", { name: PRICE });
      const words = [
        page.getByText("55 objects, each copied in three caches so that the shop answers fast"),
        page.getByRole("definition").filter({ hasText: "A label that cached objects share" }),
        page.getByRole("definition").filter({ hasText: "A cached copy that is older" }),
      ];
      for (const word of words) {
        await expectVisible(word);
        expect(await top(word)).toBeLessThan(await top(first));
      }
      await expectVisible(first);
    });

    test("the verdict, the reasons and the tags need no scrolling", async ({ page }) => {
      for (const scenario of SCENARIOS) {
        await choose(page, scenario);
        await expectVisible(outcome(page));
        await expectVisible(panel(page).locator(".plan"));
        const rejected = (await outcome(page).textContent())?.startsWith("Rejected");
        if (rejected) {
          await expectVisible(panel(page).locator(".reasons"));
        } else {
          await expectVisible(approve(page));
          await expectVisible(reject(page));
        }
      }
    });

    test("the reason or the question of a run without a plan needs no scrolling", async ({
      page,
    }) => {
      for (const { scenario, heading } of UNPLANNED) {
        await choose(page, scenario, heading);
        await expectVisible(outcome(page));
        await expectVisible(panel(page).locator(".answer"));
      }
    });

    test("the verification needs no scrolling after an approval", async ({ page }) => {
      for (const scenario of [PRICE, RENAME]) {
        await choose(page, scenario);
        await approve(page).click();
        await expect(outcome(page)).toContainText(/verif/);
        await expectVisible(outcome(page));
        await expect(approve(page)).toHaveCount(0);
      }
    });
  });
}

test("the first view says that the copies are fresh, not that the caches are full", async ({
  page,
}) => {
  await expect(outcome(page)).toHaveText("Every cached copy is fresh");
  await expect(panel(page)).not.toContainText(/full/i);
});

test("a correct plan ends fresh, with one node still to fill", async ({ page }) => {
  await choose(page, PRICE);
  await approve(page).click();
  const refill = page.getByTestId("refill");
  await expect(refill).toContainText("Every copy is fresh again.");
  await expect(refill).toContainText(
    "Each visit reached one of the two Varnish nodes: the other stores its own copy when a request reaches it.",
  );
  await expect(panel(page)).not.toContainText(/full/i);
});

test("a plan over the blast radius shows all that it attempted", async ({ page }) => {
  await choose(page, VAT);
  for (const tag of [
    "price:es",
    "category:shoes",
    "category:bags",
    "category:jackets",
    "category:hats",
  ]) {
    await expect(panel(page).locator(".plan")).toContainText(tag);
  }
  await expect(panel(page).locator(".reasons")).toHaveText(
    "Blast radius too large: 94.5% of Redis, Varnish and Akamai. The maximum is 25%.",
  );
  await expect(panel(page).locator(".plan")).toContainText("Redis → Varnish → Akamai");
  await expect(impact(page)).toHaveCount(3);
  for (const layer of await impact(page).all()) {
    await expect(layer).toContainText("52 of 55, 94.5% (max. 25%)");
  }
  await expect(objects(page).first()).toBeHidden();
  await page.getByText("52 affected objects").click();
  await expect(objects(page)).toHaveCount(52);
  const keys = await objects(page).locator("code").allTextContents();
  expect(new Set(keys).size).toBe(52);
  await expect(objects(page).first()).toBeVisible();
  await expect(approve(page)).toHaveCount(0);
});

test("a plan with a protected tag names it and shows the object", async ({ page }) => {
  await choose(page, CHECKOUT);
  await expect(panel(page).locator(".reasons")).toHaveText("Protected tag: page:checkout");
  await expect(objects(page)).toHaveText("Checkout page checkout");
  await expect(approve(page)).toHaveCount(0);
});

test("a plan that breaks two rules names both", async ({ page }) => {
  await choose(page, FOOTER);
  await expect(panel(page).locator(".reasons li")).toHaveText([
    "Protected tag: layout:global",
    "Blast radius too large: 54.5% of Redis, Varnish and Akamai. The maximum is 25%.",
  ]);
});

test("affected objects are listed once, and a layer that differs is named", async ({ page }) => {
  await choose(page, PRICE);
  await expect(objects(page)).toHaveText([
    "Category listing: shoes listing:shoes",
    "Spanish price of product 101 price:es:101",
    "Product page 101 product:101",
  ]);
  await choose(page, RENAME);
  await expect(objects(page)).toHaveCount(3);
  await expect(objects(page).filter({ hasText: "Not reached" })).toHaveText(
    "Category listing: shoes listing:shoesNot reached in Redis",
  );
});

test("the vocabulary and the objects of the shop are defined", async ({ page }) => {
  const shop = page.getByRole("region", { name: "The 55 objects of the shop" });
  await expect(shop.getByRole("listitem")).toHaveText([
    "24 product pages",
    "24 Spanish prices",
    "4 category listings",
    "1 home page",
    "1 sale banner",
    "1 checkout page",
  ]);
  const scenarios = page.getByRole("region", { name: "Choose a scenario" });
  await expect(scenarios.getByRole("term")).toHaveText(["Tag", "Stale"]);
  await expect(page.getByRole("term")).toHaveText(["Tag", "Stale"]);
  await choose(page, PRICE);
  await expect(panel(page).getByRole("term")).toHaveText(["Blast radius"]);
  await expect(panel(page).getByRole("definition")).toContainText("up to 25%");
  await choose(page, CHECKOUT);
  await expect(panel(page).getByRole("term")).toHaveText(["Blast radius", "Protected"]);
});

test("the trace is complete, and collapsed until it is opened", async ({ page }) => {
  const open = () => page.getByText(/^Trace of the run/).click();
  const kinds = () =>
    trace(page).evaluateAll((steps) => steps.map((step) => step.getAttribute("data-kind")));
  const planned = ["request", "mcp-call", "mcp-call", "mcp-call", "plan", "policy"];

  await choose(page, VAT);
  await expect(trace(page).first()).toBeHidden();
  await open();
  await expect(trace(page).first()).toBeVisible();
  // Seven calls: it inspects each of its five tags.
  const calls = Array.from({ length: 7 }, () => "mcp-call");
  expect(await kinds()).toEqual(["request", ...calls, "plan", "policy"]);

  await choose(page, PRICE);
  await approve(page).click();
  await expect(trace(page).first()).toBeHidden();
  await open();
  await expect(trace(page).last()).toBeVisible();
  const executed = ["approval", "execution", "verification", "refill", "verification"];
  expect(await kinds()).toEqual([...planned, ...executed]);
});

test("the keyboard alone completes a run, and the focus follows the outcome", async ({ page }) => {
  await failNext(page, "varnish");
  const press = async (button: ReturnType<typeof approve>) => {
    await button.focus();
    await page.keyboard.press("Enter");
  };
  await press(page.getByRole("button", { name: PRICE }));
  await expect(outcome(page)).toContainText("Accepted");
  await expect(outcome(page)).toBeFocused();
  // From the outcome, the next control in the page is the decision.
  await page.keyboard.press("Tab");
  await expect(approve(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(outcome(page)).toHaveText("Varnish failed.");
  await expect(outcome(page)).toBeFocused();
  await press(retry(page));
  await expect(outcome(page)).toContainText("verified");
  await expect(outcome(page)).toBeFocused();
  await press(page.getByRole("button", { name: PRICE }));
  await expect(outcome(page)).toContainText("Accepted");
  await press(reject(page));
  await expect(outcome(page)).toContainText("You rejected");
  await expect(outcome(page)).toBeFocused();
});

/** Texts of the page whose contrast with their background is under 4.5:1. */
const lowContrast = (page: Page) =>
  page.evaluate(() => {
    const colour = {
      parse(value: string) {
        if (!value.startsWith("rgb")) throw new Error(`Cannot read the colour ${value}`);
        const [r = 0, g = 0, b = 0, alpha = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
        return { rgb: [r, g, b], alpha };
      },
      luminance(value: string) {
        const [r = 0, g = 0, b = 0] = colour
          .parse(value)
          .rgb.map((channel) => channel / 255)
          .map((channel) =>
            channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
          );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      },
    };
    const low: string[] = [];
    let checked = 0;
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const element = texts.currentNode.parentElement;
      const text = texts.currentNode.textContent?.trim();
      if (!element || !text || !element.checkVisibility() || element.closest("script")) continue;
      let behind: Element | null = element;
      while (behind && colour.parse(getComputedStyle(behind).backgroundColor).alpha === 0) {
        behind = behind.parentElement;
      }
      if (!behind) throw new Error(`No background behind: ${text}`);
      const a = colour.luminance(getComputedStyle(element).color);
      const b = colour.luminance(getComputedStyle(behind).backgroundColor);
      const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      checked += 1;
      if (contrast < 4.5) low.push(`${contrast.toFixed(2)} ${text}`);
    }
    if (checked < 20) throw new Error(`Only ${checked} texts were checked`);
    return low;
  });

for (const [name, reach] of Object.entries(STATES)) {
  test(`no sideways scroll on a narrow screen: ${name}`, async ({ page }) => {
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.reload();
      await reach(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `at ${width} pixels`).toBe(0);
    }
  });

  test(`readable text in both schemes: ${name}`, async ({ page }) => {
    await reach(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      expect(await lowContrast(page), colorScheme).toEqual([]);
    }
  });
}
