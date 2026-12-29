import type { Catalogue } from "./catalogue.ts";
import { LAYER_ORDER, type LayerName } from "./layers.ts";
import type { Refill } from "./refill.ts";
import type { StaleObjects } from "./verification.ts";

export interface SpreadCopy {
  /** The layer that stored the copy. */
  readonly layer: LayerName;
  /** The layer that still held it. */
  readonly from: LayerName;
}

/** The copies of an object that did not come from the shop. A stale object with any was spread. */
export const spreadCopies = (refilled: Refill, key: string): SpreadCopy[] =>
  LAYER_ORDER.flatMap((layer) =>
    refilled[layer].flatMap((copy) =>
      copy.key === key && copy.from !== "shop" ? [{ layer, from: copy.from }] : [],
    ),
  );

/**
 * The stale object to inspect: the first that the refill spread, otherwise the first of all.
 * The order is that of the catalogue, because the order of the lists depends on the browser.
 */
export function chooseStale(
  catalogue: Catalogue,
  stale: StaleObjects,
  refilled: Refill,
): string | undefined {
  const found = new Set(LAYER_ORDER.flatMap((layer) => stale[layer]));
  const ordered = [...catalogue.keys()].filter((key) => found.has(key));
  return ordered.find((key) => spreadCopies(refilled, key).length > 0) ?? ordered[0];
}
