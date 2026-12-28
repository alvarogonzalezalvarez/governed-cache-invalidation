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

export interface AffectedObject {
  readonly key: string;
  /** Layers where the tags do not reach the object, although they do in another layer. */
  readonly notIn: readonly LayerName[];
}

/** One entry per object that the tags reach in any layer. */
export function affectedObjects(impact: readonly LayerImpact[]): AffectedObject[] {
  const keys = [...new Set(impact.flatMap((layer) => layer.keys))].toSorted();
  return keys.map((key) => ({
    key,
    notIn: impact.filter((layer) => !layer.keys.includes(key)).map(({ layer }) => layer),
  }));
}
