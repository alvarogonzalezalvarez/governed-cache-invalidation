# governed-cache-invalidation

Demo of governed cache invalidation by tags over MCP. An agent proposes a plan, a deterministic policy validates it, a human approves it, and only then an idempotent executor purges three simulated cache layers (Redis, Varnish and Akamai style). The agent has no tool that can purge anything.

**Live demo:** <https://cache-lab.alvarogonzalezalvarez.com>

> **Status:** v1 is live, with a fake model. Its behaviour is specified in [`openspec/specs/cache-invalidation/`](openspec/specs/cache-invalidation/spec.md), and its approved proposal is in the [archive](openspec/changes/archive/2026-12-28-governed-cache-invalidation/).

Everything is simulated, with synthetic data, and runs in the browser. Decisions are recorded in `docs/adr/`, and the rules for coding agents in [`AGENTS.md`](AGENTS.md).

## Development

Requires pnpm 12, which installs the pinned Node.js version.

```sh
pnpm install
pnpm exec playwright install chromium # once, for the browser tests
pnpm verify
```

`pnpm test` runs the unit, contract and eval tests, and `pnpm test:browser` the browser tests against a local Workers runtime.

## Deployment

The author deploys, and creates the DNS record by hand.

```sh
pnpm build
pnpm wrangler deploy
# Attach cache-lab.alvarogonzalezalvarez.com in the Cloudflare dashboard, then:
CONTRACT_BASE_URL=https://cache-lab.alvarogonzalezalvarez.com pnpm test:http
```

## License

[MIT](LICENSE)
