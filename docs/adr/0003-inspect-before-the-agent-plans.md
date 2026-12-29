---
status: accepted
date: 2026-12-29
decision-makers: Álvaro González Álvarez
amended-by: 0004
---

# Inspect the caches before the agent plans, not as one of its tools

## Context and Problem Statement

To diagnose a URL, something has to request it and compare what each cache layer answers. A request that misses makes the layer store a copy, so inspecting changes the caches. The first invariant of this project says that no tool within reach of the agent changes a cache layer. Who runs the inspection?

## Considered Options

* The application runs it before the agent plans, and the agent reads the report
* An MCP tool that the agent calls when it wants
* An MCP tool that reads the layers from the inside, without requests

## Decision Outcome

Chosen option: "The application runs it before the agent plans", because it keeps the invariant literally true and the evidence reproducible.

- The inspector is deterministic code. It sees only HTTP-like answers and the list of entries of the origin cache, as an operator would.
- The visitor starts it by choosing a request that names a URL. It runs once, before planning.
- The agent gets one more read tool, `read_inspection`, which returns the finished report.
- The report declares every copy that the inspection itself created.

### Rejected alternatives

- **A tool that inspects:** the agent could change the caches, as often as it wanted. The invariant would need an exception, and exceptions are where permissions leak.
- **Reading from the inside:** nothing would change, but the demo would claim a view that real caches behind a load balancer do not give.

### Consequences

* Good, because the model interprets facts and never produces them.
* Good, because the inspector can be tested without a model.
* Bad, because the agent cannot ask for a second URL. If that is ever needed, it takes a new decision.
