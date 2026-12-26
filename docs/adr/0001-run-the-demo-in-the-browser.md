---
status: accepted
date: 2026-12-26
decision-makers: Álvaro González Álvarez
---

# Run the whole demo in the browser, as a static TypeScript application

## Context and Problem Statement

The proposal asks for in-memory state, sessions that cannot affect each other, a real MCP tool surface and no running cost, but does not say where the demo runs. Where do the simulated layers, the MCP server and the approval gate live?

## Considered Options

* In the visitor's browser, served as static files
* On a Cloudflare Worker, with one Durable Object per session

## Decision Outcome

Chosen option: "In the visitor's browser", because each visitor gets isolated state by construction, and there is no backend to pay for, rate-limit or abuse.

- **MCP:** the official SDK 2.x (`@modelcontextprotocol/server` and `@modelcontextprotocol/client`), connected through its in-memory transport. The agent receives only the client.
- **Toolchain:** TypeScript, pnpm, Vitest, Playwright, Oxlint and Oxfmt, as in `ai-portfolio-platform`. Vite builds the application.
- **UI:** TypeScript and the DOM, without a framework: one page with few states.
- **Hosting:** Cloudflare Workers Static Assets, on the demo's own subdomain.

### Consequences

* Good, because a visitor cannot affect another one, and closing the page discards everything.
* Good, because the browser runs the same code as the unit tests and evals.
* Bad, because the separation between agent and executor is architectural: import rules and the MCP tool surface enforce it, not a server. A visitor with developer tools can call the executor, which only changes their own synthetic data. The demo must not claim otherwise.
* Bad, because a live LLM in v2 needs a server-side component to hold the key and the limits. ADR 0002 covers it.

### Confirmation

A prototype on 2026-12-26 connected client and server in memory, listed a tool and called it. Its Vite bundle was 442 kB (116 kB with gzip) and imported no Node.js module.
