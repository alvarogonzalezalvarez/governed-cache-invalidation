/** What an inspection reports. Only types: the inspector itself is out of reach for the agent. */

export type Comparison = "equal" | "different" | "incomplete";

export type Origin = "this-inspection" | "earlier-inspection" | "unknown";

/** How a copy differs from the fresh answer of the shop. */
export interface Compared {
  readonly comparison: Comparison;
  /** Fields that both have, with another value. */
  readonly different: readonly string[];
  /** Fields that only the fresh answer has. */
  readonly missing: readonly string[];
}

/** Where a copy is. Varnish nodes are numbered in the order in which they answered. */
export interface Place {
  readonly layer: "akamai" | "varnish" | "redis";
  readonly node?: number;
}

/** What a layer or node held before the inspection. Times are in seconds. */
export interface Held {
  readonly tags: readonly string[];
  readonly age: number;
  /** What the shop declares for the CDN and Varnish, and what is left of it. */
  readonly lifetime?: { readonly declared: number; readonly left: number };
}

export interface InspectedCopy extends Place {
  /** Missing when the object was not cached before the inspection. */
  readonly before?: Held;
  /** Missing when there is still no copy, because no request got that far. */
  readonly compared?: Compared;
  readonly origin?: Origin;
}

export interface KnownReport {
  readonly url: string;
  readonly known: true;
  readonly conclusion: string;
  readonly nodesSeen: number;
  readonly copies: readonly InspectedCopy[];
  /** The copies that inspections stored, this one or an earlier one, in words. */
  readonly footprint: readonly string[];
  readonly limits: readonly string[];
}

export interface UnknownReport {
  readonly url: string;
  readonly known: false;
  readonly conclusion: string;
}

export type InspectionReport = KnownReport | UnknownReport;

const LAYERS = { akamai: "the CDN (Akamai)", redis: "Redis" } as const;

/** The name of a layer or node inside a sentence. */
export const placeName = ({ layer, node }: Place): string =>
  layer === "varnish" ? `Varnish node ${node}` : LAYERS[layer];

const words = new Intl.ListFormat("en-GB");
export const inWords = (items: readonly string[]): string => words.format(items);

/** The copies that do not equal the fresh answer. */
export const unequalCopies = (report: InspectionReport): readonly InspectedCopy[] =>
  report.known
    ? report.copies.filter(({ compared }) => compared && compared.comparison !== "equal")
    : [];
