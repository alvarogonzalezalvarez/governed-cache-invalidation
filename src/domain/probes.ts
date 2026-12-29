import { fieldsAt, LIFETIMES, type Catalogue, type Fields } from "./catalogue.ts";
import type { Clock } from "./clock.ts";
import type { CacheAnswer, Probes } from "./inspector.ts";
import type { HeldCopy, Layers } from "./layers.ts";
import { keyOf } from "./urls.ts";
import { visit, type Passed } from "./visit.ts";

function known(url: string): string {
  const key = keyOf(url);
  if (!key) throw new Error(`The shop has no ${url}`);
  return key;
}

const at = (passed: readonly Passed[], layer: Passed["layer"]): Passed | undefined =>
  passed.find((step) => step.layer === layer);

/** The simulated network: turns the state of the layers into answers with ages, ids and bodies. */
export function createProbes(catalogue: Catalogue, layers: Layers, clock: Clock): Probes {
  const body = (key: string, version: number): Fields => {
    const object = catalogue.get(key);
    if (!object) throw new Error(`Unknown catalogue object: ${key}`);
    return fieldsAt(object, version);
  };
  const copyAnswer = (copy: HeldCopy) => ({
    age: clock.now - copy.storedAt,
    tags: copy.tags,
    body: body(copy.key, copy.version),
  });
  const cacheAnswer = ({ hit, copy }: Passed): CacheAnswer => ({
    state: hit ? "hit" : "miss",
    ...copyAnswer(copy),
  });
  // The request that misses is the one that stores the object, so both share the id.
  const varnishAnswer = (passed: Passed): CacheAnswer => ({
    ...cacheAnswer(passed),
    xVarnish: passed.hit ? [clock.nextId(), passed.copy.id] : [passed.copy.id],
  });

  return {
    throughCdn(url) {
      const { passed } = visit(catalogue, layers, known(url));
      const cdn = at(passed, "akamai");
      if (!cdn) throw new Error("The CDN did not answer.");
      const varnish = at(passed, "varnish");
      return {
        ...cacheAnswer(cdn),
        copyId: cdn.copy.id,
        ...(varnish && { forwarded: varnishAnswer(varnish) }),
      };
    },
    throughBalancer(url) {
      const { passed } = visit(catalogue, layers, known(url), { through: "balancer" });
      const varnish = at(passed, "varnish");
      if (!varnish) throw new Error("Varnish did not answer.");
      return varnishAnswer(varnish);
    },
    redisEntry(key) {
      const copy = layers.redis.find(key);
      return copy && { copyId: copy.id, ...copyAnswer(copy) };
    },
    shop(url) {
      const key = known(url);
      return {
        body: body(key, catalogue.get(key)?.version ?? 0),
        sMaxage: LIFETIMES.varnish,
        edgeControl: LIFETIMES.akamai,
      };
    },
  };
}
