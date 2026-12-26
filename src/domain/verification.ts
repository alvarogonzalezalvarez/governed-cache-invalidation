import type { Catalogue } from "./catalogue.ts";
import { LAYER_ORDER, type LayerName, type Layers } from "./layers.ts";

export type StaleObjects = Readonly<Record<LayerName, readonly string[]>>;

/** Compares versions and never trusts tags: a copy older than the catalogue is stale. */
export function findStale(catalogue: Catalogue, layers: Layers): StaleObjects {
  const stale: Record<LayerName, string[]> = { redis: [], varnish: [], akamai: [] };
  for (const name of LAYER_ORDER) {
    stale[name] = layers[name]
      .copies()
      .filter(({ key, version }) => version < (catalogue.get(key)?.version ?? 0))
      .map(({ key }) => key);
  }
  return stale;
}
