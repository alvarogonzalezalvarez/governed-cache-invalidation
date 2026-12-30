import type { Catalogue } from "../domain/catalogue.ts";
import { h } from "./dom.ts";

export interface ShopPages {
  /** The numbers of the products of each category, in the order of the catalogue. */
  readonly categories: ReadonlyMap<string, readonly string[]>;
  /** The titles of the other pages. */
  readonly others: readonly string[];
}

const PRODUCT = "product:";
const CATEGORY = "category:";
/** Every page of the shop has the common header and footer. */
const PAGE = "layout:global";

/**
 * What a visitor can name. It reads only keys, tags and titles, which no content change touches:
 * a field or a version would reveal which product changed.
 */
export function pagesOf(catalogue: Catalogue): ShopPages {
  const categories = new Map<string, string[]>();
  const others: string[] = [];
  for (const { id, title, tags } of catalogue.values()) {
    const category = tags.find((tag) => tag.startsWith(CATEGORY))?.slice(CATEGORY.length);
    if (id.startsWith(PRODUCT) && category !== undefined) {
      const products = categories.get(category) ?? [];
      categories.set(category, [...products, id.slice(PRODUCT.length)]);
    } else if (tags.includes(PAGE)) {
      others.push(title);
    }
  }
  return { categories, others };
}

const entry = (name: string, content: readonly string[]) =>
  h("li", {}, h("strong", {}, `${name}: `), content.join(", "));

export function shopList(catalogue: Catalogue): HTMLElement {
  const { categories, others } = pagesOf(catalogue);
  return h(
    "details",
    { class: "shop-list" },
    h("summary", {}, "What is in the shop"),
    h(
      "ul",
      {},
      [...categories].map(([name, products]) => entry(`Products in ${name}`, products)),
      entry("Other pages", others),
    ),
  );
}
