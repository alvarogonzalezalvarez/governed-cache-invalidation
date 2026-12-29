---
status: accepted
date: 2026-12-29
decision-makers: Álvaro González Álvarez
amends: 0004
---

# Inspect one stale object after the refill, also when the request names no URL

## Context and Problem Statement

ADR 0004 lets the application inspect again after the refill, but only "the same URL" that the request named. A run that starts from a content change names none, so when its purge leaves a stale object the page reports it and never shows its copies. In the scenario of product 103 that hides the cause: the Redis entry lacks a tag. What may the application inspect after the refill?

## Considered Options

* The URL of the request and, when something else is stale, one stale object
* Every stale object
* Every object that changed, before the plan too
* Only the URL of the request, as now

## Decision Outcome

Chosen option: "The URL of the request and, when something else is stale, one stale object", because it follows from the result of the run and its cost has a limit.

This amends one detail of ADR 0004, what is inspected after the refill:

- The URL that the request names is always inspected again: that is the proof that the page is cured.
- If verification finds stale objects and none of them is that URL, one of them is inspected too: the first that the refill spread, otherwise the first in a fixed order.
- There are at most two inspections after the refill.

Who runs them, when, and why the agent cannot read them does not change. The choice is deterministic code, like the inspector.

### Rejected alternatives

- **Every stale object:** a bad plan can leave dozens. One example shows the cause, and verification already counts the rest.
- **Every object that changed, before the plan:** the open question there is the reach, which `inspect_tag` answers. Each inspection could store copies in Varnish, and the URL could reveal what the agent has to ask about.
- **Only the URL of the request:** the page would keep telling the visitor that something is stale without showing it.

### Consequences

* Good, because what is inspected depends on the state of the caches, not on how the scenario is worded.
* Good, because a missing tag can be seen in the report instead of only explained.
* Bad, because the inspection of a stale object can store one more old copy, in the Varnish node that had none. The report declares it, and the last verification runs after it.
* Bad, because verification reads the versions of the catalogue, which only the simulation knows. A real system would need another way to find a stale object to inspect.
