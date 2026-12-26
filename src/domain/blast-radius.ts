import { LAYER_ORDER, type LayerName, type ReadonlyLayers } from "./layers.ts";

export interface LayerImpact {
  readonly layer: LayerName;
  /** Objects that the tags would purge from this layer. */
  readonly keys: readonly string[];
  /** Objects that the layer holds now. */
  readonly total: number;
  /** `keys` as a share of `total`, from 0 to 1. */
  readonly share: number;
}

export function blastRadius(layers: ReadonlyLayers, tags: readonly string[]): LayerImpact[] {
  return LAYER_ORDER.map((layer) => {
    const keys = [...new Set(tags.flatMap((tag) => layers[layer].keysForTag(tag)))].toSorted();
    const total = layers[layer].copies().length;
    return { layer, keys, total, share: total === 0 ? 0 : keys.length / total };
  });
}
