import {
  changeContent,
  createCatalogue,
  DEFAULT_SEED,
  random,
  type Catalogue,
  type Edit,
} from "./catalogue.ts";
import { Clock, HOUR, MINUTE } from "./clock.ts";
import { createLayers, tagsIn, type Balancer, type Layers, type NodeIndex } from "./layers.ts";
import { Inspector } from "./inspector.ts";
import { createProbes } from "./probes.ts";
import { visit } from "./visit.ts";

export interface World {
  readonly catalogue: Catalogue;
  readonly layers: Layers;
  readonly clock: Clock;
  /** It remembers the copies that its inspections stored, also those of the past. */
  readonly inspector: Inspector;
}

/** Something that happened in the shop before the run, a number of seconds ago. */
export type PastEvent = { readonly ago: number } & (
  | { readonly kind: "change"; readonly keys: readonly string[]; readonly edit: Edit }
  | {
      readonly kind: "purge";
      readonly tag: string;
      /** A Varnish node that the purge did not reach. */
      readonly missed?: NodeIndex;
    }
  /** Visitors that the balancer sent to this node. */
  | { readonly kind: "visit"; readonly keys: readonly string[]; readonly node: NodeIndex }
  | { readonly kind: "inspection"; readonly url: string }
);

/** When the first copies were stored, and when visitors last renewed those of the CDN. */
const WARMED = 3 * HOUR;
const RENEWED = 4 * MINUTE;

function seeded(seed: number): Balancer {
  const next = random(seed);
  return () => (next() < 0.5 ? 0 : 1);
}

function replay({ catalogue, layers, inspector }: World, event: PastEvent): void {
  switch (event.kind) {
    case "change":
      changeContent(catalogue, event.keys, event.edit);
      break;
    case "purge":
      layers.redis.purge(event.tag);
      layers.varnish.nodes.forEach((node, i) => {
        if (i !== event.missed) node.purge(event.tag);
      });
      layers.akamai.purge(event.tag);
      break;
    case "visit":
      for (const key of event.keys) {
        visit(catalogue, layers, key, { node: layers.varnish.nodes[event.node] });
      }
      break;
    case "inspection":
      inspector.inspect(event.url);
      break;
    default:
      event satisfies never;
  }
}

/**
 * A fresh shop with full caches, after the given events. Each run starts from a new one.
 * One visit brought each object, so one Varnish node holds it and the other does not.
 */
export function createWorld(
  seed: number = DEFAULT_SEED,
  past: readonly PastEvent[] = [],
  balancer: Balancer = seeded(seed),
): World {
  const clock = new Clock();
  const catalogue = createCatalogue(seed);
  const layers = createLayers(clock, balancer);
  const inspector = new Inspector(createProbes(catalogue, layers, clock));
  const world: World = { catalogue, layers, clock, inspector };
  const [first] = layers.varnish.nodes;

  clock.now = -WARMED;
  for (const object of catalogue.values()) {
    layers.redis.store(object.id, object.version, tagsIn("redis", object));
    first.store(object.id, object.version, tagsIn("varnish", object));
  }
  for (const event of past.toSorted((a, b) => b.ago - a.ago)) {
    clock.now = -event.ago;
    layers.akamai.expire();
    replay(world, event);
  }
  // The CDN keeps its copies for minutes only, so recent visitors brought the ones it has now.
  clock.now = -RENEWED;
  layers.akamai.expire();
  for (const key of catalogue.keys()) {
    const node = layers.varnish.nodes.find((candidate) => candidate.find(key)) ?? first;
    visit(catalogue, layers, key, { node });
  }
  clock.now = 0;
  return world;
}
