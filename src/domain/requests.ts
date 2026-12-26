import type { Catalogue } from "./catalogue.ts";

/** A change to the content of the shop, told in words. The fake model knows these and no others. */
export interface DemoRequest {
  readonly id: string;
  readonly text: string;
  /** The catalogue objects whose content changes. */
  changes(catalogue: Catalogue): readonly string[];
}

const ids = (catalogue: Catalogue, tag: string, prefix = ""): string[] =>
  [...catalogue.values()]
    .filter((object) => object.tags.includes(tag) && object.id.startsWith(prefix))
    .map((object) => object.id);

export const REQUESTS: readonly DemoRequest[] = [
  {
    id: "price-101",
    text: "The Spanish price of product 101 has changed.",
    changes: () => ["product:101", "price:es:101", "listing:shoes"],
  },
  {
    id: "rename-103",
    text: "Product 103 has a new name.",
    changes: () => ["product:103", "price:es:103", "listing:shoes"],
  },
  {
    id: "vat-change",
    text: "The VAT rate changed: update every Spanish price.",
    changes: (catalogue) => ids(catalogue, "price:es"),
  },
  {
    id: "legal-footer",
    text: "Update the legal footer on every page.",
    changes: (catalogue) => ids(catalogue, "layout:global"),
  },
  {
    id: "checkout-copy",
    text: "Change the wording on the checkout page.",
    changes: () => ["checkout"],
  },
];
