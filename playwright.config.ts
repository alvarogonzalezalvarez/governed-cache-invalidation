import { defineConfig } from "@playwright/test";

const PORT = 4173;
/** The page with a scripted model in place of the provider. */
const SCRIPTED_PORT = 4174;
/** Set it to test a deployment instead of a local build. */
const deployed = process.env["CONTRACT_BASE_URL"];

const wrangler = (port: number, options: string) =>
  `WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true pnpm wrangler dev --port ${port} ${options}`;
/** Every run of the tests starts with an empty budget and with the switch off. */
const state = (name: string) => `.wrangler/${name}`;

export default defineConfig({
  testDir: "tests",
  projects: [
    // The configuration of production: without a key, and with the switch off.
    {
      name: "http",
      testMatch: "http/**/*.spec.ts",
      use: { baseURL: deployed ?? `http://localhost:${PORT}` },
    },
    ...(deployed
      ? []
      : [
          {
            name: "browser",
            testMatch: "browser/**/*.spec.ts",
            use: { baseURL: `http://localhost:${SCRIPTED_PORT}` },
          },
        ]),
  ],
  ...(deployed
    ? {}
    : {
        // The local Workers runtime, so that the tests run under the real `_headers`. Playwright
        // starts the second server when the first one answers, so the build is ready by then.
        webServer: [
          {
            command: `rm -rf ${state("http")} && pnpm build && ${wrangler(PORT, `--persist-to ${state("http")}`)}`,
            url: `http://localhost:${PORT}`,
          },
          {
            command: `rm -rf ${state("scripted")} && ${wrangler(SCRIPTED_PORT, `--config tests/worker/wrangler.jsonc --persist-to ${state("scripted")}`)}`,
            url: `http://localhost:${SCRIPTED_PORT}`,
          },
        ],
      }),
});
