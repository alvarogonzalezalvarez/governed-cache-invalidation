import { CATEGORIES, type Catalogue, type Edit } from "./catalogue.ts";
import { HOUR, MINUTE } from "./clock.ts";
import type { PastEvent } from "./world.ts";

/** Something that a visitor can ask for, told in words. The fake model knows these and no others. */
export interface DemoRequest {
  readonly id: string;
  readonly text: string;
  /** The catalogue objects whose content changes when the run starts. None by default. */
  changes?(catalogue: Catalogue): readonly string[];
  readonly edit?: Edit;
  /** The page to inspect before the agent plans. */
  readonly url?: string;
  /** What happened in the shop before the run, as events and in words. */
  readonly past?: { readonly events: readonly PastEvent[]; readonly text: string };
}

const ids = (catalogue: Catalogue, tag: string, prefix = ""): string[] =>
  [...catalogue.values()]
    .filter((object) => object.tags.includes(tag) && object.id.startsWith(prefix))
    .map((object) => object.id);

const PRODUCT_108 = ["product:108", "price:es:108", "listing:bags"];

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
    edit: { set: "name" },
  },
  {
    id: "vat-change",
    text: "The VAT rate changed: update every Spanish price.",
    // The pages and the listings show the prices, as in the scenarios of one product.
    changes: (catalogue) => [
      ...ids(catalogue, "price:es"),
      ...CATEGORIES.flatMap((category) => ids(catalogue, `category:${category}`)),
    ],
  },
  {
    id: "legal-footer",
    text: "Update the legal footer on every page.",
    changes: (catalogue) => ids(catalogue, "layout:global"),
    edit: { set: "footer" },
  },
  {
    id: "checkout-copy",
    text: "Change the wording on the checkout page.",
    changes: () => ["checkout"],
  },
  {
    id: "some-price",
    text: "A product has a new price.",
    changes: () => ["product:110", "price:es:110", "listing:bags"],
    edit: { set: "price" },
  },
  {
    id: "old-name-108",
    text: "/es/product/108 still shows the old name.",
    url: "/es/product/108",
    past: {
      text: "Product 108 got a new name an hour ago. The purge that followed did not reach one of the two Varnish nodes.",
      events: [
        // Both nodes hold the page, and only the first one holds the price and the listing.
        { ago: 150 * MINUTE, kind: "visit", keys: ["product:108"], node: 1 },
        { ago: HOUR, kind: "change", keys: PRODUCT_108, edit: { set: "name" } },
        { ago: HOUR, kind: "purge", tag: "product:108", missed: 1 },
        { ago: 50 * MINUTE, kind: "visit", keys: PRODUCT_108, node: 0 },
        { ago: 4 * MINUTE, kind: "visit", keys: ["product:108"], node: 1 },
      ],
    },
  },
  {
    id: "size-guide-114",
    text: "/es/product/114 does not show its new size guide.",
    url: "/es/product/114",
    past: {
      text: "The page of product 114 got a size guide half an hour ago. Nothing was purged.",
      events: [
        {
          ago: 30 * MINUTE,
          kind: "change",
          keys: ["product:114"],
          edit: { add: "sizeGuide" },
        },
      ],
    },
  },
  {
    id: "check-120",
    text: "Is /es/product/120 out of date?",
    url: "/es/product/120",
    past: {
      text: "The page of product 120 was not cached until somebody inspected it 2 hours ago. Its content has not changed.",
      events: [
        { ago: 2 * HOUR, kind: "purge", tag: "product:120" },
        { ago: 2 * HOUR, kind: "inspection", url: "/es/product/120" },
      ],
    },
  },
];

/** Everything whose content changed for this request, before the run or when it starts. */
export function changedBy(request: DemoRequest, catalogue: Catalogue): string[] {
  const before = (request.past?.events ?? []).flatMap((event) =>
    event.kind === "change" ? event.keys : [],
  );
  return [...new Set([...before, ...(request.changes?.(catalogue) ?? [])])];
}
