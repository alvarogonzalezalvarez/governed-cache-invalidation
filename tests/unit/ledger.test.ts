import { describe, expect, it } from "vitest";
import { MAX_CALL_COST } from "../../src/protocol/live.ts";
import { Ledger, type Day } from "../../src/worker/ledger.ts";
import { costOf, DAILY_CAP } from "../../src/worker/limits.ts";
import { budgetOf, memory } from "./proxy-doubles.ts";

const EVENING = Date.UTC(2026, 11, 30, 23, 59, 59);
const NEXT_DAY = Date.UTC(2026, 11, 31);

describe("daily cap", () => {
  it("gives the money to one of 20 calls that arrive at once when only one fits", async () => {
    const { budget, ledger } = budgetOf(MAX_CALL_COST * 2 - 1);
    const given = await Promise.all(Array.from({ length: 20 }, () => budget.reserve()));
    expect(given.filter((id) => id !== undefined)).toHaveLength(1);
    expect(ledger.spent).toBe(MAX_CALL_COST);
  });

  it("never reserves more than half a dollar a day", () => {
    const ledger = new Ledger(memory<Day>(), () => EVENING);
    let calls = 0;
    while (ledger.reserve()) calls += 1;
    expect(DAILY_CAP).toBe(500_000);
    expect(calls).toBe(277);
    expect(ledger.spent).toBeLessThanOrEqual(DAILY_CAP);
  });

  it("keeps the whole reservation of a call whose cost is unknown", () => {
    const ledger = new Ledger(memory<Day>(), () => EVENING, MAX_CALL_COST);
    ledger.reserve();
    expect(ledger.spent).toBe(MAX_CALL_COST);
    expect(ledger.reserve()).toBeUndefined();
  });

  it("replaces a reservation by the real cost, only once", () => {
    const ledger = new Ledger(memory<Day>(), () => EVENING, MAX_CALL_COST + 400);
    const id = ledger.reserve() ?? "";
    expect(ledger.reserve()).toBeUndefined();
    ledger.settle(id, 400);
    ledger.settle(id, 0);
    ledger.settle("another", 0);
    expect(ledger.spent).toBe(400);
    expect(ledger.reserve()).toBeDefined();
  });

  it("starts again with a new UTC day, without the reservations of the day before", () => {
    let now = EVENING;
    const ledger = new Ledger(memory<Day>(), () => now, MAX_CALL_COST);
    const id = ledger.reserve() ?? "";
    expect(ledger.reserve()).toBeUndefined();
    now = NEXT_DAY;
    expect(ledger.reserve()).toBeDefined();
    // The cost of a call that crossed midnight gives nothing back to the new day.
    ledger.settle(id, 0);
    expect(ledger.spent).toBe(MAX_CALL_COST);
  });
});

describe("cost of a call", () => {
  it("is a whole number of millionths, rounded up", () => {
    expect(costOf(8000, 2000)).toBe(1800);
    expect(costOf(3000, 200)).toBe(400);
    expect(costOf(1, 0)).toBe(1);
  });
});
