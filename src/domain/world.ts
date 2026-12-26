import { createCatalogue, DEFAULT_SEED, type Catalogue } from "./catalogue.ts";
import { createLayers, type Layers } from "./layers.ts";

export interface World {
  readonly catalogue: Catalogue;
  readonly layers: Layers;
}

/** A fresh shop with warm caches. Reset is a new world from the same seed. */
export function createWorld(seed: number = DEFAULT_SEED): World {
  const catalogue = createCatalogue(seed);
  return { catalogue, layers: createLayers(catalogue) };
}
