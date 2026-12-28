import type { Catalogue, CatalogueObject } from "./catalogue.ts";

/** Mandatory purge order: origin side first, so that an outer layer cannot re-cache stale content. */
export const LAYER_ORDER = ["redis", "varnish", "akamai"] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

export interface CachedCopy {
  readonly key: string;
  readonly version: number;
  /** The tags under which the layer would purge this copy, sorted. */
  readonly tags: readonly string[];
}

export interface Layer {
  readonly name: LayerName;
  store(key: string, version: number, tags: readonly string[]): void;
  /** Keys that a purge of this tag would remove now. */
  keysForTag(tag: string): string[];
  purge(tag: string): void;
  /** The copies that the layer can still serve, sorted by key. */
  copies(): CachedCopy[];
}

const byKey = (a: CachedCopy, b: CachedCopy): number => a.key.localeCompare(b.key);

/** Redis style: a tag-to-keys index next to the values. A purge reads the set and deletes its keys. */
export class RedisLayer implements Layer {
  readonly name = "redis";
  readonly #values = new Map<string, number>();
  readonly #index = new Map<string, Set<string>>();

  store(key: string, version: number, tags: readonly string[]): void {
    this.#values.set(key, version);
    for (const tag of tags) {
      const keys = this.#index.get(tag) ?? new Set<string>();
      this.#index.set(tag, keys.add(key));
    }
  }

  #tagsOf(key: string): string[] {
    return [...this.#index]
      .filter(([, keys]) => keys.has(key))
      .map(([tag]) => tag)
      .toSorted();
  }

  keysForTag(tag: string): string[] {
    // Other tag sets keep the names of deleted keys, as they would in Redis.
    return [...(this.#index.get(tag) ?? [])].filter((key) => this.#values.has(key)).toSorted();
  }

  purge(tag: string): void {
    for (const key of this.#index.get(tag) ?? []) this.#values.delete(key);
    this.#index.delete(tag);
  }

  copies(): CachedCopy[] {
    return [...this.#values]
      .map(([key, version]) => ({ key, version, tags: this.#tagsOf(key) }))
      .toSorted(byKey);
  }
}

interface VarnishObject {
  readonly version: number;
  readonly xkey: readonly string[];
  readonly storedAt: number;
}

/** Varnish style: a purge adds a ban, and objects stored before it are no longer served. */
export class VarnishLayer implements Layer {
  readonly name = "varnish";
  readonly #objects = new Map<string, VarnishObject>();
  readonly #bans = new Map<string, number>();
  #clock = 0;

  store(key: string, version: number, tags: readonly string[]): void {
    this.#clock += 1;
    this.#objects.set(key, { version, xkey: tags, storedAt: this.#clock });
  }

  #banned(object: VarnishObject): boolean {
    return object.xkey.some((tag) => (this.#bans.get(tag) ?? 0) > object.storedAt);
  }

  keysForTag(tag: string): string[] {
    return this.copies()
      .filter(({ key }) => this.#objects.get(key)?.xkey.includes(tag))
      .map(({ key }) => key);
  }

  purge(tag: string): void {
    this.#clock += 1;
    this.#bans.set(tag, this.#clock);
  }

  copies(): CachedCopy[] {
    return [...this.#objects]
      .filter(([, object]) => !this.#banned(object))
      .map(([key, { version, xkey }]) => ({ key, version, tags: xkey.toSorted() }))
      .toSorted(byKey);
  }
}

/** Akamai style: each edge object carries its cache tags, and a purge by tag removes those that match. */
export class AkamaiLayer implements Layer {
  readonly name = "akamai";
  readonly #edge = new Map<string, { version: number; cacheTags: ReadonlySet<string> }>();

  store(key: string, version: number, tags: readonly string[]): void {
    this.#edge.set(key, { version, cacheTags: new Set(tags) });
  }

  keysForTag(tag: string): string[] {
    return [...this.#edge]
      .filter(([, object]) => object.cacheTags.has(tag))
      .map(([key]) => key)
      .toSorted();
  }

  purge(tag: string): void {
    for (const key of this.keysForTag(tag)) this.#edge.delete(key);
  }

  copies(): CachedCopy[] {
    return [...this.#edge]
      .map(([key, { version, cacheTags }]) => ({ key, version, tags: [...cacheTags].toSorted() }))
      .toSorted(byKey);
  }
}

export type Layers = Readonly<Record<LayerName, Layer>>;

/** The layers without `store` and `purge`, for code that must only read them. */
export type ReadonlyLayers = Readonly<
  Record<LayerName, Pick<Layer, "name" | "keysForTag" | "copies">>
>;

export interface TagDrift {
  readonly layer: LayerName;
  readonly key: string;
  readonly missingTag: string;
}

/** Deliberate tagging mistake: the origin cache does not know that this listing shows product 103. */
export const TAG_DRIFT: readonly TagDrift[] = [
  { layer: "redis", key: "listing:shoes", missingTag: "product:103" },
];

/** The tags under which this layer stores an object. */
export function tagsIn(layer: LayerName, object: CatalogueObject): string[] {
  return object.tags.filter(
    (tag) =>
      !TAG_DRIFT.some(
        (drift) => drift.layer === layer && drift.key === object.id && drift.missingTag === tag,
      ),
  );
}

/** Three warm layers: each one holds the current version of every catalogue object. */
export function createLayers(catalogue: Catalogue): Layers {
  const layers: Layers = {
    redis: new RedisLayer(),
    varnish: new VarnishLayer(),
    akamai: new AkamaiLayer(),
  };
  for (const name of LAYER_ORDER) {
    for (const object of catalogue.values()) {
      layers[name].store(object.id, object.version, tagsIn(name, object));
    }
  }
  return layers;
}

/** Identifies what the layers hold, so that an approval can tell whether they have changed. */
export function fingerprint(layers: ReadonlyLayers): string {
  return JSON.stringify(LAYER_ORDER.map((name) => layers[name].copies()));
}
