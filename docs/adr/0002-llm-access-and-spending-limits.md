---
status: accepted
date: 2026-12-26
decision-makers: Álvaro González Álvarez
---

# Reach a live LLM through a provider-independent proxy with hard spending limits

## Context and Problem Statement

V1 plans with a deterministic fake model. V2 wants a live LLM on a public page without accounts, where anyone can send requests. How does the demo reach a model without depending on one provider, exposing a key or allowing unlimited spending?

This ADR blocks any live model. It does not block v1.

## Considered Options

* A proxy on a Cloudflare Worker that holds the key and enforces the limits
* The visitor brings their own API key
* Calls from the browser with a shared key

## Decision Outcome

Chosen option: "A proxy on a Cloudflare Worker", because it is the only one that keeps the key secret, enforces the limits before spending and works for every visitor.

- **Provider independence:** the planner stays behind the interface that the fake implements in v1. The proxy exposes the demo's own request format, and one adapter per provider translates it. The browser never loads a vendor SDK.
- **Same authority:** a live model gets the same MCP client as the fake, and its plans go through the same policy and human approval.
- **Daily cap:** a counter with strong consistency reserves the maximum cost of a request before sending it. When the cap is reached, the proxy refuses.
- **Per-request ceiling:** maximum input size, output tokens and number of tool-call rounds, set in the proxy.
- **Kill switch:** a setting that disables live calls without a deployment.
- **Fallback:** when live calls are refused or fail, the demo says so and offers the fake.
- **Second barrier:** a spending limit in the provider's own account, set by the author.

CI and the evals that gate a merge keep using the fake.

### Rejected alternatives

- **Visitor's own key:** no cost, but most visitors would not try the demo, and it asks them to paste a secret into a public page.
- **Shared key in the browser:** the key is public, so no limit can be enforced.

### Values set by the author

- **First provider and model:** Anthropic, Claude Haiku 5.5 (`claude-haiku-5-5`).
- **Per call:** at most 8,000 input tokens and 2,000 output tokens, thinking included.
- **Per request:** at most 4 model calls.
- **Daily cap:** 0.50 US dollars, the currency of the provider's bill.
- **Provider account:** a monthly spend limit of 10 US dollars.

At the list price on 2026-12-26 (0.10 and 0.50 US dollars per million input and output tokens), a request at every ceiling costs about 0.007 US dollars. The token ceilings are estimates: v2 measures real use and checks the model against the evals.

### Consequences

* Good, because the worst daily cost is known in advance.
* Bad, because v2 adds a backend with state, which v1 does not have.
