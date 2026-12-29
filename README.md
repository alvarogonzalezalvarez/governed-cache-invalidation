# governed-cache-invalidation

Demo of governed cache invalidation by tags over MCP. An agent proposes a plan, a deterministic policy validates it, a human approves it, and only then an idempotent executor purges three simulated cache layers (Redis, Varnish and Akamai style). The agent has no tool that can purge anything.

When a request names a page, plain code inspects it first: it asks each cache layer, and both Varnish nodes behind their load balancer, and compares every copy with a fresh answer. The agent reads that report but cannot run the inspection ([ADR 0003](docs/adr/0003-inspect-before-the-agent-plans.md)). It can then propose a plan, answer that no purge is needed, or ask a question.

When an approved purge completes and the caches refill, the same code inspects the page again, so the demo shows the state that the purge left ([ADR 0004](docs/adr/0004-inspect-again-after-the-refill.md)). If something else is still stale, and that page is not, it also inspects one stale object, even when the request names no page: one that the refill spread, otherwise the first in a fixed order ([ADR 0005](docs/adr/0005-inspect-a-stale-object-after-the-refill.md)). The agent never sees the reports made after the refill.

**Live demo:** <https://cache-lab.alvarogonzalezalvarez.com>

> **Status:** v1 is live, with a fake model. Its behaviour is specified in [`openspec/specs/`](openspec/specs/). Approved proposals are in [`openspec/changes/`](openspec/changes/), and in its [archive](openspec/changes/archive/) once they are finished.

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
