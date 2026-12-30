import { MAX_CALL_COST } from "../protocol/live.ts";
import { DAILY_CAP } from "./limits.ts";

/** A place for one value that answers without waiting, such as a key of a Durable Object. */
export interface Slot<T> {
  get(): T | undefined;
  put(value: T): void;
  clear(): void;
}

export interface Day {
  readonly date: string;
  /** In millionths of a US dollar, open reservations included. */
  readonly spent: number;
  /** The reservations whose real cost is not known. */
  readonly open: readonly string[];
}

/**
 * The spending of the current UTC day. Its methods never wait, so two calls cannot take the same
 * money: a Durable Object runs them one after the other.
 */
export class Ledger {
  readonly #slot: Slot<Day>;
  readonly #now: () => number;
  readonly #cap: number;

  constructor(slot: Slot<Day>, now: () => number, cap: number = DAILY_CAP) {
    this.#slot = slot;
    this.#now = now;
    this.#cap = cap;
  }

  get spent(): number {
    return this.#today().spent;
  }

  /** Whether one more call fits now. It takes nothing, so only `reserve` can allow a call. */
  hasRoom(): boolean {
    return this.#today().spent + MAX_CALL_COST <= this.#cap;
  }

  /** Takes the maximum cost of a call. Answers its reservation, or nothing if it does not fit. */
  reserve(): string | undefined {
    if (!this.hasRoom()) return undefined;
    const day = this.#today();
    const id = crypto.randomUUID();
    this.#slot.put({
      ...day,
      spent: day.spent + MAX_CALL_COST,
      open: [...day.open, id],
    });
    return id;
  }

  /** Replaces a reservation by its real cost. One that is never settled stays spent. */
  settle(id: string, cost: number): void {
    const day = this.#today();
    // Settled before, or reserved on another day, whose money does not matter any more.
    if (!day.open.includes(id)) return;
    this.#slot.put({
      ...day,
      spent: day.spent - MAX_CALL_COST + cost,
      open: day.open.filter((other) => other !== id),
    });
  }

  #today(): Day {
    const date = new Date(this.#now()).toISOString().slice(0, 10);
    const stored = this.#slot.get();
    return stored?.date === date ? stored : { date, spent: 0, open: [] };
  }
}
