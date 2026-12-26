# governed-cache-invalidation

Demo of governed cache invalidation by tags over MCP. An agent proposes a plan, a deterministic policy validates it, a human approves it, and only then an idempotent executor purges three simulated cache layers (Redis, Varnish and Akamai style). The agent has no tool that can purge anything.

> **Status:** in development. The approved proposal and its tasks are in [`openspec/changes/governed-cache-invalidation/`](openspec/changes/governed-cache-invalidation/).

Everything is simulated, with synthetic data, and runs in the browser. Decisions are recorded in `docs/adr/`, and the rules for coding agents in [`AGENTS.md`](AGENTS.md).

## Development

Requires pnpm 12, which installs the pinned Node.js version.

```sh
pnpm install
pnpm verify
```

## License

[MIT](LICENSE)
