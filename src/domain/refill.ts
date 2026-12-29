import type { Catalogue } from "./catalogue.ts";
import type { LayerName, Layers } from "./layers.ts";
import { visit } from "./visit.ts";

export interface StoredCopy {
  readonly key: string;
  /** Who answered the visit: the layer that still held the object, or the shop. */
  readonly from: LayerName | "shop";
}

/** The copies that each layer stored. */
export type Refill = Readonly<Record<LayerName, readonly StoredCopy[]>>;

/**
 * Simulates one visit to each object. Every layer that misses stores the copy it gets, so a stale
 * copy left near the origin spreads outwards again.
 */
export function refill(catalogue: Catalogue, layers: Layers, keys: readonly string[]): Refill {
  const stored: Record<LayerName, StoredCopy[]> = { redis: [], varnish: [], akamai: [] };
  for (const key of new Set(keys)) {
    const { from, passed } = visit(catalogue, layers, key);
    for (const { layer, hit } of passed) {
      if (!hit) stored[layer].push({ key, from });
    }
  }
  return stored;
}
