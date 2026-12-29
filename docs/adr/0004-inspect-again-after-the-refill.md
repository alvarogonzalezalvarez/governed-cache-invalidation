---
status: accepted
date: 2026-12-29
decision-makers: Álvaro González Álvarez
amends: 0003
amended-by: 0005
---

# Inspect the same URL again after the refill

## Context and Problem Statement

ADR 0003 says that the inspection "runs once, before planning". After an approved purge and its refill, the page therefore still shows a diagnosis of copies that no longer exist. An inspection can change the caches, because a request that misses stores a copy. May the application inspect a second time, and who starts it?

## Considered Options

* The application inspects the same URL again, after the refill
* The visitor asks for it with a button
* No second inspection: the page only marks the first one as old

## Decision Outcome

Chosen option: "The application inspects the same URL again, after the refill", because the page then shows the state that the purge left without asking the visitor to know that something is out of date.

This amends one detail of ADR 0003, when an inspection runs: before planning and, when an execution completes, once more after its refill. Who runs it, and why, does not change: the inspector is still deterministic code, no tool starts it, and the agent can only read the first report.

### Rejected alternatives

- **A button:** the old diagnosis stays on the page until someone presses it, and each press may store more copies.
- **Only marking the first one as old:** it is honest and cheaper, but the visitor never sees whether the diagnosed page is cured.

### Consequences

* Good, because diagnosis, purge and proof use the same method.
* Good, because the agent gains nothing: its connection is closed before the visitor approves.
* Bad, because the second inspection also stores a copy in a Varnish node that has none. The report declares it, and the verification runs after it.
