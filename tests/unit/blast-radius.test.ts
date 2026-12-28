import { describe, expect, it } from "vitest";
import { affectedObjects, blastRadius } from "../../src/domain/blast-radius.ts";
import { createWorld } from "../../src/domain/world.ts";

const affected = (tag: string) => affectedObjects(blastRadius(createWorld().layers, [tag]));

describe("affected objects", () => {
  it("lists each object once when every layer agrees", () => {
    expect(affected("product:101")).toEqual([
      { key: "listing:shoes", notIn: [] },
      { key: "price:es:101", notIn: [] },
      { key: "product:101", notIn: [] },
    ]);
  });

  it("names the layer where the tags miss an object", () => {
    expect(affected("product:103")).toEqual([
      { key: "listing:shoes", notIn: ["redis"] },
      { key: "price:es:103", notIn: [] },
      { key: "product:103", notIn: [] },
    ]);
  });

  it("lists the 24 Spanish prices once, with titles that state no amount", () => {
    const { catalogue } = createWorld();
    const keys = affected("price:es").map(({ key }) => key);
    expect(keys).toHaveLength(24);
    expect(new Set(keys).size).toBe(24);
    expect(catalogue.get("price:es:102")?.title).toBe("Spanish price of product 102");
  });
});
