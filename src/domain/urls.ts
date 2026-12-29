import { createCatalogue } from "./catalogue.ts";

/** The address of an object of the shop. Each object has its own. */
export function urlOf(key: string): string {
  if (key === "home") return "/es";
  return `/es/${key
    .replace(/^price:es:/, "price:")
    .replace(/^listing:/, "category:")
    .replace(":", "/")}`;
}

// The objects of the shop are always the same: a seed only decides which ones are on sale.
const KEYS = new Map([...createCatalogue().keys()].map((key) => [urlOf(key), key]));

/** The object at an address, or nothing when the shop has no such address. */
export const keyOf = (url: string): string | undefined => KEYS.get(url);
