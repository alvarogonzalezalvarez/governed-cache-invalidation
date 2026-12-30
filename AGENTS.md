# AGENTS.md — governed-cache-invalidation

## Project
Demo of governed cache invalidation by tags: an agent plans over MCP, a deterministic policy validates, a human approves, an idempotent executor purges three simulated layers, and verification proves the result. A TypeScript application that runs in the visitor's browser. Only the live model, when the visitor chooses it, needs a server: a proxy on a Cloudflare Worker. The fake planner is the default. Decisions: `docs/adr/`. Workflow conventions come from `ai-portfolio-platform`.

## Invariants
- The agent plans and never executes. No tool that it can reach changes a cache layer; import rules in `.oxlintrc.json` enforce it and must not be relaxed.
- Policy, execution and verification are plain deterministic code, never model judgement.
- No real Akamai, Varnish or Redis, no authentication, and no persistence beyond what the proxy needs: the spending of the day, and each run for at most 10 minutes. The non-goals of the approved proposals are binding.
- No LLM vendor SDK. The browser reaches the model only through the proxy, under the limits of ADR 0002.
- The live model stays off until `evals/ready.json` holds and the author turns it on. Agents never turn it on, call the provider or run the live evals.
- Never invent or infer facts about the author. Ask instead.
- Never change DNS or Cloudflare settings, and never read secrets.

## Language
- Repo artifacts (code, docs, specs, ADRs, commits): English.
- Replies to the user in chat: Spanish.

## Human approval gates

| Gate | The author approves |
|---|---|
| G1 | The proposal, before any implementation |
| G2 | The merge to `main` |
| G3 | The production deployment |
| G4 | DNS and Cloudflare dashboard changes, always made by hand |
| G5 | Facts about the author, including the portfolio case study |

## Workflow
1. Propose the change with OpenSpec and stop. Write no implementation until the author approves it (G1).
2. Implement `tasks.md` in order, one section at a time. Run the check that each task names, and tick the task only when that check passes.
3. Stop and ask if a requirement is ambiguous or would have to change. For a detail that the spec leaves open, choose the simplest option that is easy to undo and list it in the summary.
4. While working, run only the affected checks. Run `pnpm verify` at the end. After two failed attempts with the same cause, stop and report.
5. A reviewer with a clean context checks every scenario of the spec, without editing. Fix the confirmed findings. Archive the change only when every task is ticked.

Do what was asked; list other improvements instead of making them. Structural decisions need an ADR in `docs/adr/`; never rewrite the decision of an accepted one. If the decision changes, a new ADR replaces it. If only a detail changes, a new ADR amends it, and only the header of the old one is edited (`amends`, `amended-by`).

Never weaken, skip or delete a test, lint rule or spec scenario to get a passing run.

## Git
- Atomic Conventional Commits. Keep specs and ADRs in separate commits from implementation.
- Commit locally on `<type>/<change-id>` branches, never on `main`. The author pushes, merges and deploys.
- Never bypass hooks or rewrite published history.

## Structure
- `src/domain/`: catalogue, layers, inspector, policy, executor, verification and trace. Plain TypeScript. The inspector only sees the answers to its requests, never the layers.
- `src/mcp/`: MCP server with the read and plan tools: `inspect_tag`, `estimate_blast_radius`, `plan_invalidation` and `read_inspection`, which returns a finished report and never starts an inspection.
- `src/agent/`: the planners behind an interface, the fake and the live one; they only receive an MCP client, and the live one also the requests to the proxy.
- `src/protocol/`: what the page and the proxy say to each other.
- `src/worker/`: the proxy: kill switch, budget, runs, instructions, tool definitions and the adapter of the provider. Nothing in the browser imports it.
- `src/ui/`: the session and the approval interface. The session inspects the page that the request names before the agent plans and again after the refill, and then one stale object if something is stale and that page is not. The only caller of the executor.
- `evals/`: the cases, judge, baseline and command of the live evals, their published reports, and `ready.json`. Whoever adjusts the instructions must not open `evals/held-out.ts`, its history or `evals/reports/held-out/`.
- `tests/unit/`, `tests/contract/`, `tests/evals/`, `tests/browser/`, `tests/http/`, and `tests/worker/`, the proxy with a scripted model.

## Commands
pnpm pins Node.js and every dependency in `package.json`.
- Install: `pnpm install` (also enables the git hooks)
- Fix formatting: `pnpm format`
- Fast checks (format, lint, types): `pnpm check`; runs before every commit
- Validate OpenSpec specs and changes: `pnpm check:specs`
- Full verification: `pnpm verify`; it needs no key and calls no provider
- Live evals: `pnpm evals:live development` or `pnpm evals:live held-out`; only the author runs them, because they cost money
