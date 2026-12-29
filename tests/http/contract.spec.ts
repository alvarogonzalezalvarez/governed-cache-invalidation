import { expect, test } from "@playwright/test";

// The HTTP contract of the published demo. The browser tests run it against a local Workers
// runtime; `CONTRACT_BASE_URL=https://… pnpm test:http` runs it against a deployment.

/** The default of Cloudflare for static files: a copy is used only after checking it. */
const REVALIDATED = "public, max-age=0, must-revalidate";

test("serves the demo with its security headers", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/html");
  const policy = response.headers()["content-security-policy"];
  expect(policy).toContain("default-src 'self'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["strict-transport-security"]).toContain("max-age=");
  expect(await response.text()).toContain("<title>Governed cache invalidation</title>");
});

test("serves the script, and makes browsers check it on every visit", async ({ request }) => {
  const page = await (await request.get("/")).text();
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(page)?.[1] ?? "";
  const response = await request.get(script);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("javascript");
  expect(response.headers()["cache-control"]).toBe(REVALIDATED);
});

// During a deployment, a new page can ask for an asset that is not there yet. A browser that kept
// that error would show a broken page until its cache is cleared by hand.
test("does not let browsers keep the error of a missing asset", async ({ request }) => {
  const response = await request.get("/assets/no-such-file.css");
  expect(response.status()).toBe(404);
  expect(response.headers()["cache-control"]).toBe(REVALIDATED);
});

test("answers 404 for an unknown path", async ({ request }) => {
  expect((await request.get("/no-such-page")).status()).toBe(404);
});
