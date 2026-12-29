import type { Catalogue } from "./catalogue.ts";
import {
  tagsIn,
  type HeldCopy,
  type LayerName,
  type Layers,
  type Store,
  type VarnishNode,
} from "./layers.ts";

/** What one layer did with a request that reached it. */
export interface Passed {
  readonly layer: LayerName;
  /** False when the layer did not hold the object, and stored the answer. */
  readonly hit: boolean;
  /** The copy that the layer holds after the request. */
  readonly copy: HeldCopy;
}

export interface Visit {
  /** Who answered: the first layer that held the object, or the shop. */
  readonly from: LayerName | "shop";
  /** The layers that the request reached, from the visitor towards the shop. */
  readonly passed: readonly Passed[];
}

export interface Route {
  /** A request can also enter at the load balancer, without the CDN. */
  readonly through?: "cdn" | "balancer";
  /** Skips the choice of the balancer. Only the replay of the past needs it. */
  readonly node?: VarnishNode;
}

/**
 * One request for an object. It goes towards the shop until something answers, and every layer
 * that it passed stores the copy it got.
 */
export function visit(
  catalogue: Catalogue,
  layers: Layers,
  key: string,
  { through = "cdn", node }: Route = {},
): Visit {
  const object = catalogue.get(key);
  if (!object) throw new Error(`Unknown catalogue object: ${key}`);

  // The node is chosen only when the request gets as far as the balancer.
  const doors: readonly (readonly [LayerName, () => Store])[] = [
    ["akamai", () => layers.akamai],
    ["varnish", () => node ?? layers.varnish.route()],
    ["redis", () => layers.redis],
  ];
  const missed: { layer: LayerName; store: Store }[] = [];
  let answer: { layer: LayerName; copy: HeldCopy } | undefined;
  for (const [layer, open] of through === "cdn" ? doors : doors.slice(1)) {
    const store = open();
    const copy = store.find(key);
    if (copy) {
      answer = { layer, copy };
      break;
    }
    missed.push({ layer, store });
  }

  const version = answer?.copy.version ?? object.version;
  const passed: Passed[] = missed.map(({ layer, store }) => ({
    layer,
    hit: false,
    copy: store.store(key, version, tagsIn(layer, object)),
  }));
  if (answer) passed.push({ ...answer, hit: true });
  return { from: answer?.layer ?? "shop", passed };
}
