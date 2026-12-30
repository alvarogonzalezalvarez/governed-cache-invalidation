import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "vite";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");

/** The entry of a Wrangler configuration. Its comments go on lines of their own. */
function entryOf(config: string): string {
  const main = /^\s*"main": "([^"]+)"/m.exec(readFileSync(resolve(ROOT, config), "utf8"))?.[1];
  if (!main) throw new Error(`${config} has no entry.`);
  return resolve(ROOT, config, "..", main);
}

/** Every file that the entry reaches, from the bundler itself. */
async function modules(entry: string): Promise<string[]> {
  const found = new Set<string>();
  await build({
    configFile: false,
    root: ROOT,
    logLevel: "silent",
    build: { write: false, ssr: entry, rollupOptions: { external: ["cloudflare:workers"] } },
    plugins: [{ name: "modules", moduleParsed: ({ id }) => void found.add(id.replace(ROOT, "")) }],
  });
  return [...found];
}

describe("the Worker of production", () => {
  it("has the adapter of the provider and not the scripted one", async () => {
    const files = await modules(entryOf("wrangler.jsonc"));
    expect(files).toContain("/src/worker/providers/anthropic.ts");
    expect(files.filter((file) => file.startsWith("/tests/"))).toEqual([]);
  });

  it("is not the one of the tests, which has only the scripted adapter", async () => {
    const files = await modules(entryOf("tests/worker/wrangler.jsonc"));
    expect(files).toContain("/tests/worker/scripted.ts");
    expect(files).not.toContain("/src/worker/providers/anthropic.ts");
  });

  it("has no secret in its configuration", () => {
    const config = readFileSync(resolve(ROOT, "wrangler.jsonc"), "utf8");
    expect(config).not.toMatch(/sk-ant|"vars"|ANTHROPIC_API_KEY/);
  });
});
