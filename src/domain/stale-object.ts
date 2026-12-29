import type { Catalogue } from "./catalogue.ts";
import { LAYER_ORDER, type LayerName } from "./layers.ts";
import type { Refill } from "./refill.ts";
import type { StaleObjects } from "./verification.ts";
import type { World } from "./world.ts";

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

/** Why an object is still stale after a refill that spread an old copy of it. */
export interface SpreadCause {
  /** The layer that kept the old copy. */
  readonly from: LayerName;
  /** The layers that copied it back. */
  readonly to: readonly LayerName[];
  /** The tags of the plan that the object should have and that copy lacks. */
  readonly lacks: readonly string[];
}

/** Nothing when the refill spread no old copy of the object: a fresh one can spread too. */
export function spreadCause(
  refilled: Refill,
  key: string,
  { catalogue, layers }: Pick<World, "catalogue" | "layers">,
  planned: readonly string[],
): SpreadCause | undefined {
  const { version = 0, tags = [] } = catalogue.get(key) ?? {};
  const held = (layer: LayerName) => layers[layer].copies().find((copy) => copy.key === key);
  const isOld = (layer: LayerName): boolean => (held(layer)?.version ?? version) < version;
  // Both ends: one old copy in a Varnish node does not tell which node the refill reached.
  const old = spreadCopies(refilled, key).filter(({ layer, from }) => isOld(from) && isOld(layer));
  const from = old[0]?.from;
  if (!from) return undefined;
  const kept = held(from)?.tags ?? [];
  return {
    from,
    to: old.map(({ layer }) => layer),
    lacks: planned.filter((tag) => tags.includes(tag) && !kept.includes(tag)),
  };
}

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
