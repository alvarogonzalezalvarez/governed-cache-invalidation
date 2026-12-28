import type { Catalogue } from "./catalogue.ts";
import { LAYER_ORDER, tagsIn, type LayerName, type Layers } from "./layers.ts";

export interface StoredCopy {
  readonly key: string;
  /** Who answered the visit: the layer that still held the object, or the shop. */
  readonly from: LayerName | "shop";
}

/** The copies that each layer stored. */
export type Refill = Readonly<Record<LayerName, readonly StoredCopy[]>>;

/** A visit enters through the CDN and goes towards the origin until something answers. */
const VISIT_ORDER = LAYER_ORDER.toReversed();

/**
 * Simulates one visit to each object. Every layer that misses stores the copy it gets, so a stale
 * copy left near the origin spreads outwards again.
 */
export function refill(catalogue: Catalogue, layers: Layers, keys: readonly string[]): Refill {
  const stored: Record<LayerName, StoredCopy[]> = { redis: [], varnish: [], akamai: [] };
  for (const key of new Set(keys)) {
    const object = catalogue.get(key);
    if (!object) throw new Error(`Unknown catalogue object: ${key}`);

    const missed: LayerName[] = [];
    let from: StoredCopy["from"] = "shop";
    let version = object.version;
    for (const name of VISIT_ORDER) {
      const copy = layers[name].copies().find((candidate) => candidate.key === key);
      if (copy) {
        from = name;
        version = copy.version;
        break;
      }
      missed.push(name);
    }
    for (const name of missed) {
      layers[name].store(key, version, tagsIn(name, object));
      stored[name].push({ key, from });
    }
  }
  return stored;
}
