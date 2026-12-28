# Proposal: Improve the presentation of the demo

## Why

The demo proves its thesis, but a visitor has to work to see it. The plan starts below
the fold, a rejected plan buries its reason under seven copies of the same list, the
caches stay at 52 objects after a purge, and the vocabulary is never defined. It has to
be clear to a general hiring manager, not only to a platform engineer, before the
portfolio links to it.

## What Changes

- **One run panel.** The visitor chooses a scenario, and a single panel shows the
  verdict first, then the plan, the decision and the result. The separate table of
  cache layers disappears: its data moves into the panel.
- **Rejected plans are shown like accepted ones**: tags, affected objects and share of
  each layer against the limit, with the reason at the top. They are already on the
  page today, but far below the fold and repeated.
- **Objects are listed once**, with a readable title next to the key. Layers are told
  apart only where they differ. The demo has object keys, not URLs, and invents none.
- **The caches refill after a completed purge.** Simulated visits request each purged
  object again, so product 101 ends with 55 fresh objects in each layer. In the
  product 103 scenario, Varnish and Akamai copy the stale listing back from Redis, which
  shows why the origin side has to be right first. A second verification reports it.
- **Every scenario starts from a clean shop.** Today a rejected request leaves stale
  objects that the next run is blamed for, and repeating a request gives a plan for 0 of
  52 objects. The reset button goes away because nothing is left to reset.
- **Definitions in place** for tag, blast radius, protected and stale, and a breakdown of
  the 55 objects.
- **The trace stays complete**, collapsed until the visitor opens it.
- **A visual design of its own**, in light and dark, that works on a phone and with a
  keyboard. Today every click rebuilds the page and loses the focus.

## Capabilities

### New Capabilities

- `demo-interface`: what the visitor sees and can do, from choosing a scenario to
  reading its result.

### Modified Capabilities

- `cache-invalidation`: execution is followed by a refill and a second verification, and
  the trace and the evals cover both.

## Non-goals

- A live LLM: it is v2, in a later change, under ADR 0002.
- New scenarios, policy rules or MCP tools, or a different policy limit.
- A UI framework, web fonts, analytics or any request to a third party.
- A Spanish version of the interface.
- The portfolio entry, which waits until this change is live.

## Assumptions approved by the author (G1, 2026-12-28)

1. The refill runs by itself after a completed execution, without another click. It does
   not run after a partial failure until the retry completes.
2. Choosing another scenario discards a plan that is still waiting for a decision.
3. The interface stays in English and uses system fonts. It does not copy the visual
   identity of the portfolio.
4. The selector that simulates a layer failure stays, as a secondary option.

This change states no facts about the author.

## Impact

- `src/ui/`: layout, styles and rendering, and the session that drives a run.
- `src/domain/`: a new refill step, two trace steps and the object titles. The policy, the
  executor and the layers do not change.
- `src/agent/` and `src/mcp/`: no change. The import rules get stricter, so that the MCP
  server cannot reach the refill either.
- Tests: the evals gain a metric, and the browser tests change where the interface does.
- No new dependency. It needs a new deployment (G3), and no DNS change.
