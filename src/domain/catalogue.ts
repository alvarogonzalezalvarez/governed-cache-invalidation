export interface CatalogueObject {
  readonly id: string;
  readonly title: string;
  /** Canonical tags. A layer may index a copy differently (see `TAG_DRIFT`). */
  readonly tags: readonly string[];
  /** Content version. It rises with every content change. */
  version: number;
}

export type Catalogue = Map<string, CatalogueObject>;

export const CATEGORIES = ["shoes", "bags", "jackets", "hats"] as const;
export const PRODUCTS_PER_CATEGORY = 6;
export const DEFAULT_SEED = 20261226;
const FIRST_PRODUCT = 101;
const PRODUCTS_ON_SALE = 6;

/** Small deterministic generator (mulberry32), so that a seed always gives the same shop. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export function createCatalogue(seed: number = DEFAULT_SEED): Catalogue {
  const next = random(seed);
  const count = CATEGORIES.length * PRODUCTS_PER_CATEGORY;
  const onSale = new Set<number>();
  while (onSale.size < PRODUCTS_ON_SALE) onSale.add(FIRST_PRODUCT + Math.floor(next() * count));

  const catalogue: Catalogue = new Map();
  const add = (id: string, title: string, tags: string[]): void => {
    catalogue.set(id, { id, title, tags, version: 1 });
  };

  let product = FIRST_PRODUCT;
  for (const category of CATEGORIES) {
    const listed: string[] = [];
    for (let i = 0; i < PRODUCTS_PER_CATEGORY; i += 1) {
      const tag = `product:${product}`;
      const price = (10 + Math.floor(next() * 190)).toFixed(2);
      const sale = onSale.has(product) ? ["campaign:sale"] : [];
      add(tag, `Product page ${product}`, [tag, `category:${category}`, ...sale, "layout:global"]);
      add(`price:es:${product}`, `Spanish price of ${product}: ${price} €`, [tag, "price:es"]);
      listed.push(tag);
      product += 1;
    }
    add(`listing:${category}`, `Category listing: ${category}`, [
      `category:${category}`,
      ...listed,
      "layout:global",
    ]);
  }
  add("home", "Home page", ["page:home", "campaign:sale", "layout:global"]);
  add("banner:sale", "Sale banner", ["campaign:sale"]);
  add("checkout", "Checkout page", ["page:checkout", "layout:global"]);
  return catalogue;
}

/** Changes the content of the named objects, which makes every cached copy of them stale. */
export function changeContent(catalogue: Catalogue, ids: readonly string[]): void {
  for (const id of ids) {
    const object = catalogue.get(id);
    if (!object) throw new Error(`Unknown catalogue object: ${id}`);
    object.version += 1;
  }
}
