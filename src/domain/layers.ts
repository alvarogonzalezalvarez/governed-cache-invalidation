import { LIFETIMES, type CatalogueObject } from "./catalogue.ts";
import { Clock } from "./clock.ts";

/** Mandatory purge order: origin side first, so that an outer layer cannot re-cache stale content. */
export const LAYER_ORDER = ["redis", "varnish", "akamai"] as const;
export type LayerName = (typeof LAYER_ORDER)[number];

export interface CachedCopy {
  readonly key: string;
  readonly version: number;
  /** The tags under which the layer would purge this copy, sorted. */
  readonly tags: readonly string[];
}

/** One stored copy, with what an operator could learn about it by asking for it. */
export interface HeldCopy extends CachedCopy {
  /** Unique among all the copies ever stored in the same world. */
  readonly id: number;
  readonly storedAt: number;
}

/** Something that keeps copies: a layer, or one node of Varnish. */
export interface Store {
  store(key: string, version: number, tags: readonly string[]): HeldCopy;
  find(key: string): HeldCopy | undefined;
}

export interface Layer extends Store {
  readonly name: LayerName;
  /** Keys that a purge of this tag would remove now. */
  keysForTag(tag: string): string[];
  purge(tag: string): void;
  /** The objects that the layer can still serve, once each and sorted by key. */
  copies(): CachedCopy[];
  /** Every copy in the layer. Only Varnish can hold two of the same object, one in each node. */
  contents(): HeldCopy[];
}

const byKey = (a: CachedCopy, b: CachedCopy): number =>
  a.key.localeCompare(b.key) || a.version - b.version;

const plain = ({ key, version, tags }: CachedCopy): CachedCopy => ({ key, version, tags });

interface Value {
  readonly version: number;
  readonly id: number;
  readonly storedAt: number;
}

/** Redis style: a tag-to-keys index next to the values. A purge reads the set and deletes its keys. */
export class RedisLayer implements Layer {
  readonly name = "redis";
  readonly #clock: Clock;
  readonly #values = new Map<string, Value>();
  readonly #index = new Map<string, Set<string>>();

  constructor(clock: Clock = new Clock()) {
    this.#clock = clock;
  }

  store(key: string, version: number, tags: readonly string[]): HeldCopy {
    const value = { version, id: this.#clock.nextId(), storedAt: this.#clock.now };
    this.#values.set(key, value);
    for (const tag of tags) {
      const keys = this.#index.get(tag) ?? new Set<string>();
      this.#index.set(tag, keys.add(key));
    }
    return { key, ...value, tags: this.#tagsOf(key) };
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

  find(key: string): HeldCopy | undefined {
    const value = this.#values.get(key);
    return value && { key, ...value, tags: this.#tagsOf(key) };
  }

  contents(): HeldCopy[] {
    return [...this.#values]
      .map(([key, value]) => ({ key, ...value, tags: this.#tagsOf(key) }))
      .toSorted(byKey);
  }

  copies(): CachedCopy[] {
    return this.contents().map(plain);
  }
}

interface VarnishObject extends Value {
  readonly xkey: readonly string[];
  /** Position among the objects and bans of the node: objects of the same second have an order. */
  readonly order: number;
}

/** One Varnish node: a purge adds a ban, and objects stored before it are no longer served. */
export class VarnishNode implements Store {
  readonly #clock: Clock;
  readonly #objects = new Map<string, VarnishObject>();
  readonly #bans = new Map<string, number>();
  #order = 0;

  constructor(clock: Clock) {
    this.#clock = clock;
  }

  store(key: string, version: number, tags: readonly string[]): HeldCopy {
    this.#order += 1;
    const value = { version, id: this.#clock.nextId(), storedAt: this.#clock.now };
    this.#objects.set(key, { ...value, xkey: tags, order: this.#order });
    return { key, ...value, tags: tags.toSorted() };
  }

  purge(tag: string): void {
    this.#order += 1;
    this.#bans.set(tag, this.#order);
  }

  #banned(object: VarnishObject): boolean {
    return object.xkey.some((tag) => (this.#bans.get(tag) ?? 0) > object.order);
  }

  find(key: string): HeldCopy | undefined {
    return this.contents().find((copy) => copy.key === key);
  }

  contents(): HeldCopy[] {
    return [...this.#objects]
      .filter(([, object]) => !this.#banned(object))
      .map(([key, { version, id, storedAt, xkey }]) => ({
        key,
        version,
        id,
        storedAt,
        tags: xkey.toSorted(),
      }))
      .toSorted(byKey);
  }
}

export const NODES = [0, 1] as const;
export type NodeIndex = (typeof NODES)[number];

/** Decides which node gets the next request. */
export type Balancer = () => NodeIndex;

/** Varnish style: two nodes behind a load balancer, which count as one layer. */
export class VarnishLayer implements Layer {
  readonly name = "varnish";
  readonly nodes: readonly [VarnishNode, VarnishNode];
  readonly #balancer: Balancer;

  constructor(clock: Clock = new Clock(), balancer: Balancer = () => 0) {
    this.nodes = [new VarnishNode(clock), new VarnishNode(clock)];
    this.#balancer = balancer;
  }

  /** The node that gets the next request. */
  route(): VarnishNode {
    return this.nodes[this.#balancer()];
  }

  store(key: string, version: number, tags: readonly string[]): HeldCopy {
    return this.route().store(key, version, tags);
  }

  keysForTag(tag: string): string[] {
    const tagged = this.contents().filter(({ tags }) => tags.includes(tag));
    return [...new Set(tagged.map(({ key }) => key))];
  }

  purge(tag: string): void {
    for (const node of this.nodes) node.purge(tag);
  }

  /** The oldest copy of an object, because one old copy is enough to serve old content. */
  find(key: string): HeldCopy | undefined {
    return this.contents().find((copy) => copy.key === key);
  }

  contents(): HeldCopy[] {
    return this.nodes.flatMap((node) => node.contents()).toSorted(byKey);
  }

  copies(): CachedCopy[] {
    const all = this.contents();
    return all.filter(({ key }, i) => key !== all[i - 1]?.key).map(plain);
  }
}

/** Akamai style: each edge object carries its cache tags, and a purge by tag removes those that match. */
export class AkamaiLayer implements Layer {
  readonly name = "akamai";
  readonly #clock: Clock;
  readonly #edge = new Map<string, Value & { cacheTags: ReadonlySet<string> }>();

  constructor(clock: Clock = new Clock()) {
    this.#clock = clock;
  }

  store(key: string, version: number, tags: readonly string[]): HeldCopy {
    const value = { version, id: this.#clock.nextId(), storedAt: this.#clock.now };
    this.#edge.set(key, { ...value, cacheTags: new Set(tags) });
    return { key, ...value, tags: tags.toSorted() };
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

  /** Forgets the copies that are past their time to live. Only the replay of the past needs it. */
  expire(): void {
    for (const [key, { storedAt }] of this.#edge) {
      if (this.#clock.now - storedAt >= LIFETIMES.akamai) this.#edge.delete(key);
    }
  }

  find(key: string): HeldCopy | undefined {
    return this.contents().find((copy) => copy.key === key);
  }

  contents(): HeldCopy[] {
    return [...this.#edge]
      .map(([key, { version, id, storedAt, cacheTags }]) => ({
        key,
        version,
        id,
        storedAt,
        tags: [...cacheTags].toSorted(),
      }))
      .toSorted(byKey);
  }

  copies(): CachedCopy[] {
    return this.contents().map(plain);
  }
}

export interface Layers extends Readonly<Record<LayerName, Layer>> {
  readonly varnish: VarnishLayer;
  readonly akamai: AkamaiLayer;
}

/** The layers without `store` and `purge`, for code that must only read them. */
export type ReadonlyLayers = Readonly<
  Record<LayerName, Pick<Layer, "name" | "keysForTag" | "copies" | "contents">>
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

/** Three empty layers. Varnish has its two nodes behind the given balancer. */
export function createLayers(clock: Clock, balancer: Balancer): Layers {
  return {
    redis: new RedisLayer(clock),
    varnish: new VarnishLayer(clock, balancer),
    akamai: new AkamaiLayer(clock),
  };
}

/**
 * Identifies what the layers hold, so that an approval can tell whether they have changed. It
 * covers the copies of both Varnish nodes, but not which of the two holds a copy: a purge
 * reaches both, so that makes no difference to a plan.
 */
export function fingerprint(layers: ReadonlyLayers): string {
  return JSON.stringify(LAYER_ORDER.map((name) => layers[name].contents().map(plain)));
}
