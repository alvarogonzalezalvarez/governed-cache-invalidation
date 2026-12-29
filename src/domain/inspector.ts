import {
  inWords,
  placeName,
  type Compared,
  type InspectedCopy,
  type InspectionReport,
  type Origin,
  type Place,
} from "./inspection.ts";
import { keyOf } from "./urls.ts";

type Body = Readonly<Record<string, string>>;

/** What a request through the CDN or the balancer gives back. Times are in seconds. */
export interface CacheAnswer {
  readonly state: "hit" | "miss";
  readonly age: number;
  readonly tags: readonly string[];
  readonly body: Body;
  /**
   * The ids that Varnish adds: its own on a miss, and also that of the request that stored the
   * object on a hit. An answer that the CDN had in its cache has none.
   */
  readonly xVarnish?: readonly number[];
}

export interface CdnAnswer extends CacheAnswer {
  /** The id of the copy that the CDN holds after the request. */
  readonly copyId: number;
  /** What Varnish answered to the CDN, when the CDN had to ask. */
  readonly forwarded?: CacheAnswer;
}

export interface RedisEntry {
  readonly copyId: number;
  readonly age: number;
  readonly tags: readonly string[];
  readonly body: Body;
}

export interface ShopAnswer {
  readonly body: Body;
  /** Seconds that Varnish may keep the answer. */
  readonly sMaxage: number;
  /** Seconds that the CDN may keep the answer. */
  readonly edgeControl: number;
}

/** All that the inspector can do. It never receives the layers. */
export interface Probes {
  throughCdn(url: string): CdnAnswer;
  throughBalancer(url: string): CacheAnswer;
  redisEntry(key: string): RedisEntry | undefined;
  shop(url: string): ShopAnswer;
}

export const NODES_BEHIND_BALANCER = 2;
export const MAX_BALANCER_REQUESTS = 8;

function compare(body: Body, fresh: Body): Compared {
  const fields = Object.keys(fresh);
  const missing = fields.filter((field) => !(field in body));
  const different = fields.filter((field) => field in body && body[field] !== fresh[field]);
  const unequal = different.length > 0 ? "different" : "incomplete";
  const comparison = different.length + missing.length === 0 ? "equal" : unequal;
  return { comparison, different, missing };
}

const plural = (fields: readonly string[]): string =>
  `the ${fields.length === 1 ? "field" : "fields"} ${inWords(fields.map((field) => `“${field}”`))}`;

/** How copies that share a comparison compare, as the end of a sentence about them. */
function verdict({ comparison, different, missing }: Compared, many = false): string {
  const [equal, are, they] = many ? ["equal", "are", "they lack"] : ["equals", "is", "it lacks"];
  if (comparison === "equal") return `${equal} the fresh answer`;
  if (comparison === "incomplete") return `${are} incomplete: ${they} ${plural(missing)}`;
  const lacking = missing.length ? `, and ${they} ${plural(missing)}` : "";
  return `${are} different in ${plural(different)}${lacking}`;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function conclude(copies: readonly InspectedCopy[], nodesSeen: number): string {
  const compared = copies.flatMap((copy) =>
    copy.compared ? [{ name: placeName(copy), compared: copy.compared }] : [],
  );
  const isEqual = compared.every((copy) => copy.compared.comparison === "equal");
  // Copies with the same result share a sentence, and those with a problem go first.
  const groups = Map.groupBy(
    compared.toSorted((a, b) => rank(a.compared) - rank(b.compared)),
    (copy) => verdict(copy.compared),
  );
  const sentences = [...groups.values()].map((group) => {
    const subject = capital(inWords(group.map(({ name }) => name)));
    return `${subject} ${group[0] ? verdict(group[0].compared, group.length > 1) : ""}.`;
  });
  return [
    ...(isEqual ? ["Every copy found equals the fresh answer."] : sentences),
    ...(nodesSeen < NODES_BEHIND_BALANCER ? [unseen(nodesSeen)] : []),
  ].join(" ");
}

const rank = ({ comparison }: Compared): number =>
  ["different", "incomplete", "equal"].indexOf(comparison);

const unseen = (seen: number): string =>
  `Only ${seen} of ${NODES_BEHIND_BALANCER} Varnish nodes was seen: what the other holds is unknown.`;

/**
 * Diagnoses a URL as an operator would: it asks, and compares the answers. The log of the copies
 * that its requests stored is its only memory.
 */
export class Inspector {
  readonly #probes: Probes;
  readonly #stored = new Set<number>();

  constructor(probes: Probes) {
    this.#probes = probes;
  }

  inspect(url: string): InspectionReport {
    const key = keyOf(url);
    if (!key) {
      return {
        url,
        known: false,
        conclusion: `${url} is not a URL of the shop: nothing was asked.`,
      };
    }
    const fresh = this.#probes.shop(url);
    // Before the requests, because one that misses in Varnish makes Redis store the object too.
    const redisBefore = this.#probes.redisEntry(key);

    const own = new Set<number>();
    const describe = (
      place: Place,
      id: number,
      answer: Pick<CacheAnswer, "age" | "tags" | "body">,
      cached: boolean,
      declared?: number,
    ): InspectedCopy => {
      if (!cached) own.add(id);
      const earlier: Origin = this.#stored.has(id) ? "earlier-inspection" : "unknown";
      const { age, tags } = answer;
      const lifetime = declared !== undefined && {
        lifetime: { declared, left: declared - age },
      };
      return {
        ...place,
        ...(cached && { before: { tags, age, ...lifetime } }),
        compared: compare(answer.body, fresh.body),
        origin: cached ? earlier : "this-inspection",
      };
    };

    // The id of the stored object is what tells the nodes apart: the last one of the header.
    const nodes = new Map<number, InspectedCopy>();
    const observe = (answer: CacheAnswer): void => {
      const id = answer.xVarnish?.at(-1);
      if (id === undefined || nodes.has(id)) return;
      const place = { layer: "varnish", node: nodes.size + 1 } as const;
      nodes.set(id, describe(place, id, answer, answer.state === "hit", fresh.sMaxage));
    };
    for (let i = 0; i < MAX_BALANCER_REQUESTS && nodes.size < NODES_BEHIND_BALANCER; i += 1) {
      observe(this.#probes.throughBalancer(url));
    }

    // The CDN goes last: if it misses, it asks Varnish, which would store a copy unnoticed.
    const cdn = this.#probes.throughCdn(url);
    if (cdn.forwarded) observe(cdn.forwarded);
    const cdnCopy = describe(
      { layer: "akamai" },
      cdn.copyId,
      cdn,
      cdn.state === "hit",
      fresh.edgeControl,
    );

    const redis = redisBefore ?? this.#probes.redisEntry(key);
    const redisCopy: InspectedCopy = redis
      ? describe({ layer: "redis" }, redis.copyId, redis, redisBefore !== undefined)
      : { layer: "redis" };

    for (const id of own) this.#stored.add(id);
    const copies = [cdnCopy, ...nodes.values(), redisCopy];
    return {
      url,
      known: true,
      conclusion: conclude(copies, nodes.size),
      nodesSeen: nodes.size,
      copies,
      footprint: footprint(copies),
      limits: limits(nodes.size),
    };
  }
}

function footprint(copies: readonly InspectedCopy[]): string[] {
  const own = copies.flatMap((copy) =>
    copy.compared && copy.origin === "this-inspection"
      ? `This inspection stored a copy in ${placeName(copy)}, which held none. The copy ${verdict(copy.compared)}.`
      : [],
  );
  const earlier = copies.filter(({ origin }) => origin === "earlier-inspection").map(placeName);
  return [
    ...(own.length > 0 ? own : ["This inspection stored no copy."]),
    ...(earlier.length > 0
      ? [`An earlier inspection, and not a visitor, stored the copy in ${inWords(earlier)}.`]
      : []),
  ];
}

function limits(nodesSeen: number): string[] {
  return [
    "The state of the CDN is that of the one edge server that answered. Other edge servers may hold something else.",
    ...(nodesSeen < NODES_BEHIND_BALANCER ? [unseen(nodesSeen)] : []),
    "The Varnish nodes are numbered in the order in which they answered. These numbers cannot be compared with those of another inspection, where the same number may be the other node.",
  ];
}
