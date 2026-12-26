import { defineConfig } from "@playwright/test";

const PORT = 4173;
/** Set it to test a deployment instead of a local build. */
const deployed = process.env["CONTRACT_BASE_URL"];

export default defineConfig({
  testDir: "tests",
  testMatch: ["browser/**/*.spec.ts", "http/**/*.spec.ts"],
  use: { baseURL: deployed ?? `http://localhost:${PORT}` },
  ...(deployed
    ? {}
    : {
        // The local Workers runtime, so that the tests run under the real `_headers`.
        webServer: {
          command: `pnpm build && WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true pnpm wrangler dev --port ${PORT}`,
          url: `http://localhost:${PORT}`,
        },
      }),
});
