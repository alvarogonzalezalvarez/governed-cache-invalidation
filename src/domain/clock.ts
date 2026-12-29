export const MINUTE = 60;
export const HOUR = 60 * MINUTE;

/** Simulated time and ids. It stands still during a run: only the replay of the past moves it. */
export class Clock {
  /** Seconds since the start of the run, so the past is negative. */
  now = 0;
  #lastId = 32768;

  /** An id for a request or a stored copy, never given twice in the same world. */
  nextId(): number {
    this.#lastId += 1;
    return this.#lastId;
  }
}
