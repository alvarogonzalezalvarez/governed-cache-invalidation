# Design: Improve the presentation of the demo

## Context

See `proposal.md` for the motivation. What shapes the approach:

- ADR 0001 keeps the UI on TypeScript and the DOM, without a framework.
- The Content-Security-Policy is `default-src 'self'`: no inline `style` attribute, no
  external font, image or script.
- `mount` rebuilds the whole page on every action with `replaceChildren`, which is why the
  focus falls back to `body`.
- A `Session` keeps one world for all its runs, which is why runs contaminate each other.

Measured on the current version, choosing the VAT change after a run of product 101: the
plan starts at 1053 px of a 1280×800 window that does not scroll, and the page is 5690 px
high at 390×844.

## Goals / Non-Goals

**Goals:** the verdict and the decision need no scrolling; the domain stays plain,
deterministic code; every existing guarantee keeps its test.

**Non-Goals:** a component library, a design system or a general renderer. The page has
few states.

## Decisions

### D1. One panel that changes state

```
+--------------------------------------------------------+
| Title, thesis in one sentence, "everything is simulated"|
| Change > Plan > Policy > You decide > Purge > Verify   |
+----------------------+---------------------------------+
| Choose a change      | REJECTED: over the 25% limit    |
|  ( ) Price of 101    | Tags: price:es                  |
|  (*) VAT rate        | Redis    [########|---] 43.6%   |
|  ( ) ...             | Varnish  [########|---] 43.6%   |
|                      | Akamai   [########|---] 43.6%   |
| What is in the shop  | 24 objects [show]               |
| Option: fail a layer | [Approve] [Reject]  or  result  |
|                      | Trace [show]                    |
+----------------------+---------------------------------+
```

On a phone the columns stack and the panel scrolls into view. The result replaces the
approval controls, where the visitor is already looking.

*Alternative:* a wizard with one screen per step. Rejected because it hides the plan while
the visitor reads the result, and the comparison is the point.

### D2. The refill is a domain step, driven by the session

A new module in `src/domain/` walks each purged object through Akamai, Varnish, Redis and
the shop, and stores the copy in the layers that missed. The session calls it once, after
an execution returns `completed` and its verification is recorded, with the objects
removed by every attempt of the run. A second verification follows.

- The executor does not change and knows nothing about it: purging and refilling stay
  apart, and the first verification still sees the layers just as the purge left them.
- A partial failure triggers no refill, so the state that a retry expects still matches.
- Running the approved plan again after the refill finds different layers and is refused
  as `outdated`, which mutates nothing, so execution stays idempotent.
- The refill writes to the layers, so the import rule that keeps `src/mcp/` away from the
  executor also covers this module. This tightens the rule.

*Alternatives:* explaining that objects return on the next visit is cheaper, but loses the
spread of the stale listing. A "simulate visits" button adds a step that visitors would
miss.

### D3. The trace tells the two verifications apart

The verification step says whether it follows the purge or the refill. A new refill step
records, for each layer, the stored keys and the source of each copy. The panel reads its
result from the trace, so what it shows cannot differ from the evidence.

### D4. A new world for each run

Starting a scenario creates a new world and a new executor, which replaces `reset`. If the
planner fails, the session keeps the clean world and no run.

### D5. A static skeleton, and focus on the outcome

The page is built once. Only the content of the panel is replaced, and the scenario
buttons only change their state. After each action the focus goes to the heading of the
panel, which states the outcome: this keeps the keyboard position, announces the result to
a screen reader and brings the panel into view with one mechanism. A planner failure is
announced as an alert.

### D6. Affected objects grouped by object, not by layer

A pure function turns the impact per layer into one entry per object, with the layers that
the plan does not reach. The union of all layers is the reference, so a drifted tag shows
up before the approval. This only displays data that the policy already used.

Object titles come from the catalogue. The Spanish price loses its amount in the title,
because the amount would not change when the content does.

### D7. Plain CSS with a few tokens

Colours, spacing and type sizes are custom properties with `light-dark()` values. Lists
collapse with `<details>`. The share bars are decorative next to their number; their width
is set through the CSSOM, because the policy blocks `style` attributes.

### D8. How the existing tests change

No guarantee loses its test. These assertions change because the behaviour does:

| Today | After |
|---|---|
| 52 objects in each layer after approving product 101 | 3 purged, 3 refilled, 55 held, 0 stale |
| The reset button clears a run | A new scenario starts clean |
| Eval of the under-purge: 1 stale copy, in Redis | The same, plus 3 stale copies after the refill |
| Trace of an executed run ends in a verification | It continues with a refill and a second one |
| Verdict, status, verification and control texts of the old layout | The same facts in the new texts: the heading of the panel states the outcome, and the button says "Approve and purge" |
| A rejection leaves 55 objects in the table of layers | The panel says that nothing was purged, and a unit test compares the layers |

## Risks / Trade-offs

- [The refill hides the effect of the purge] → The result shows purged and refilled
  counts side by side, and the first verification stays in the trace.
- [The outcome of the product 103 scenario is harder to follow] → The panel says it in
  one sentence: Redis kept an old copy, and the other layers copied it back.
- [A specification cannot settle whether the page looks good] → The author reviews
  screenshots of every state before the change is finished (task 3.3).
- [Fitting everything in 390×844 pushes towards tiny text] → Body text stays at 16 px or
  more; details collapse first.

## Migration Plan

Static files: the author deploys the new build after the merge (G3). To roll back, deploy
the previous version.
