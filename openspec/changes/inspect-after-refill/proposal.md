# Proposal: Inspect after the refill

## Why

After an approved purge, the heading says "Purged and verified: no stale objects", and below it the inspection still says that Akamai and one Varnish node hold a different copy. Both are true, at different moments, but the page does not make that clear and the visitor reads a contradiction.

The page also says that "every cache is full and fresh again", and it opens with "Every cache is full and fresh". Fresh is true, and full is not: one of the two Varnish nodes starts empty, and each visit of the refill reaches only one of them.

## What Changes

- **A second inspection.** When an execution completes, the application inspects the same URL again, after the refill and before the last verification. It runs only if the request named a URL.
- **The current state goes first.** The conclusion and the report on the page become those of the second inspection, also when the purge did not cure the page. The first stays available, collapsed and titled as the state before the purge.
- **The second inspection declares its footprint** too. In the two scenarios that reach it, it stores a copy in the Varnish node that the refill did not reach.
- **Each check says what it covers**: the inspection covers one URL, and the verification covers every object in the caches.
- **True sentences about the refill**: each visit reached one Varnish node, and the other stores its own copy when a request reaches it. The page says "fresh" only when no old copy is left, which the fake never breaks and a real model can.
- **A true first view**: "Every cached copy is fresh" instead of "Every cache is full and fresh".
- **Node numbers are explained.** They follow the order of the answers, so node 1 of one inspection may be node 2 of the next. The report says so, and the page never compares two inspections node by node.

Scenarios that name no URL only see the new sentences about the refill and the first view. No plan, verdict or metric changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cache-inspection`: the report says what its node numbers mean.
- `cache-invalidation`: a second inspection after the refill, and its place in the trace.
- `demo-interface`: which report is the current one, and what the page says about full and fresh caches.

## Non-goals

- Inspecting after a partial failure, a rejection, an outdated approval or a run without a plan.
- A button to inspect at will, or a comparison of the two reports copy by copy.
- A new scenario on the page for a purge that does not cure. Tests reach it with an injected planner.
- Giving the second report to the agent, or planning again from it.
- Changing the refill so that it fills both nodes. A real visit does not do that.
- Recognising the same node in two inspections.
- The live model, which is `plan-with-live-model`.

## Assumptions that need the approval of the author (G1)

1. The second inspection is automatic, without a button.
2. It runs before the last verification, so that the verification also covers the copy that it stores.
3. ADR 0004 (proposed) amends one detail of ADR 0003, and the rest of that ADR stays in force.
4. The first report is kept, collapsed, instead of being removed.
5. This change goes before `plan-with-live-model`.

This change states no facts about the author.

## Impact

- `src/ui/session.ts`: one more step when an execution completes.
- `src/ui/views.ts`: which report goes first, the collapsed one and the sentences about the refill.
- `src/ui/app.ts`: the heading of the first view.
- `src/domain/inspector.ts`: one more line among the limits of the report.
- `src/domain/trace.ts`: each inspection says whether it was before the plan or after the refill.
- `src/mcp/` and `src/agent/` do not change. There is no new dependency.
- `plan-with-live-model` needs no edit: the two changes modify different requirements.
- It needs a deployment (G3) and no DNS change.
