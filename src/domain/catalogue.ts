import { HOUR, MINUTE } from "./clock.ts";

/** The named fields of an answer. */
export type Fields = Readonly<Record<string, string>>;

/** What a content change does to an object: it gives a field a new value, or adds a field. */
export type Edit = { readonly set: string } | { readonly add: string };

export interface CatalogueObject {
  readonly id: string;
  readonly title: string;
  /** Canonical tags. A layer may index a copy differently (see `TAG_DRIFT`). */
  readonly tags: readonly string[];
  /** Content version. It rises with every content change. */
  version: number;
  /** The fields of each version so far, oldest first. */
  readonly history: Fields[];
}

export type Catalogue = Map<string, CatalogueObject>;

export const CATEGORIES = ["shoes", "bags", "jackets", "hats"] as const;
export const PRODUCTS_PER_CATEGORY = 6;
export const DEFAULT_SEED = 20261226;
const FIRST_PRODUCT = 101;
const PRODUCTS_ON_SALE = 6;

/** How long each layer may keep a copy, in seconds. Only the shop declares it. */
export const LIFETIMES = { varnish: 12 * HOUR, akamai: 10 * MINUTE } as const;

/** Small deterministic generator (mulberry32), so that a seed always gives the same shop. */
export function random(seed: number): () => number {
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
  const add = (id: string, title: string, tags: string[], fields: Fields): void => {
    catalogue.set(id, { id, title, tags, version: 1, history: [fields] });
  };

  let product = FIRST_PRODUCT;
  for (const category of CATEGORIES) {
    const listed: string[] = [];
    for (let i = 0; i < PRODUCTS_PER_CATEGORY; i += 1) {
      const tag = `product:${product}`;
      const sale = onSale.has(product) ? ["campaign:sale"] : [];
      const name = `Product ${product}`;
      const price = `${product - 60} EUR`;
      add(tag, `Product page ${product}`, [tag, `category:${category}`, ...sale, "layout:global"], {
        price,
        name,
        footer: "Legal notice",
      });
      add(`price:es:${product}`, `Spanish price of product ${product}`, [tag, "price:es"], {
        price,
        name,
      });
      listed.push(tag);
      product += 1;
    }
    add(
      `listing:${category}`,
      `Category listing: ${category}`,
      [`category:${category}`, ...listed, "layout:global"],
      { products: listed.join(", "), title: category, footer: "Legal notice" },
    );
  }
  const page = { text: "Welcome", footer: "Legal notice" };
  add("home", "Home page", ["page:home", "campaign:sale", "layout:global"], page);
  add("banner:sale", "Sale banner", ["campaign:sale"], { text: "Sale" });
  add("checkout", "Checkout page", ["page:checkout", "layout:global"], { ...page, text: "Pay" });
  return catalogue;
}

/** The fields that an object had in one of its versions. */
export function fieldsAt(object: CatalogueObject, version: number): Fields {
  const fields = object.history[version - 1];
  if (!fields) throw new Error(`${object.id} has no version ${version}`);
  return fields;
}

/**
 * Changes the content of the named objects, which makes every cached copy of them stale.
 * An object without the field to set shows the change in its main field, which is its first one.
 */
export function changeContent(catalogue: Catalogue, ids: readonly string[], edit?: Edit): void {
  for (const id of ids) {
    const object = catalogue.get(id);
    if (!object) throw new Error(`Unknown catalogue object: ${id}`);
    const fields = fieldsAt(object, object.version);
    object.version += 1;
    if (edit && "add" in edit) {
      object.history.push({ ...fields, [edit.add]: `Added in version ${object.version}` });
    } else {
      const [main = ""] = Object.keys(fields);
      const field = edit && edit.set in fields ? edit.set : main;
      object.history.push({ ...fields, [field]: `Changed in version ${object.version}` });
    }
  }
}
