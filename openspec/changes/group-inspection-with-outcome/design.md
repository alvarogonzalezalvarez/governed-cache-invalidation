# Design: Group the inspection with the outcome

## Context

`panelView` builds the conclusions and the full reports apart: `conclusionView` goes before the plan and `inspectionView` after the definitions. `refillSentences` already works out why an old copy survived, for the paragraph below the table.

A throwaway prototype on a copy of the current code, served with `vite preview` and not with the Workers runtime, gave the measures below. The buttons of products 108 and 114 in D6 are measured on the build, 6 px lower than in the prototype.

## Goals / Non-Goals

**Goals:** the detail next to its verdict; one calculation of the cause; no control pushed out of view.

**Non-Goals:** new state in the session, new fields in the trace or in the reports, script for opening and closing.

## Decisions

### D1. Order

| Part | Content |
|---|---|
| 1. Outcome | Title. Then the reasons of a rejection, "The policy had accepted this plan" or the explanation of a run without a plan |
| 2. Inspection | For each current report: conclusion, cause if any, control with its report. Then the sentence about what an inspection covers. Then, collapsed, the inspection before the purge |
| 3. Plan | Tags and order, blast radius, affected objects, approve and reject |
| 4. Results | Table, sentence about the refill or about the failure, retry |
| 5. Definitions and trace | One list of definitions, and then the trace, collapsed |

Before there are results, the definitions keep their place, between the decision and the trace. A run without a plan has parts 1, 2 and 5.

### D2. Control

A `details` with a `summary`, as the trace and the earlier inspection use. The browser gives the keyboard, the open state and a focus that stays. The two texts are both in the `summary` and CSS shows one of them according to `[open]`, so no script is needed and the hidden one is not in the accessible name. In the prototype, opening and closing with the keyboard kept the scroll position and the focus at both sizes.

The inspected URL goes in the same `summary`, as text that is hidden from view and not from a screen reader: "for /es/product/108". The accessible name then starts with the visible text and changes with it. In the prototype, Chromium gave both names and the open state. An `aria-label` was rejected because it would need script to follow the state.

Alternative: a button with `aria-expanded`. Rejected because it is a second pattern for the same thing and needs script.

### D3. One region per inspection

The `section` that today holds only the report now holds the summary, the control and the report. It keeps its heading, its ids and its name, "Inspection of <URL>", which comes from a heading inside the closed report. The name was still found in the prototype with the report closed.

A report about an unknown URL has no detail, so it has no control.

### D4. Cause

One pure function receives the refill, the key, the world and the tags of the plan, and returns where the old copy came from and which tags it lacks, or nothing. The paragraph about the refill and the summary both use it, so they cannot disagree. It is the calculation that `refillSentences` has today, moved.

The author accepted one added condition on 2026-12-30: there is a cause only if the copy that spread was old. One Varnish node can give a fresh copy while the other keeps an old one, and then the refill is not why the object is stale. No scenario of the page reaches this, and a unit test does. In such a run the summary says that the refill spread no other object only when that is true.

| What the run shows | Summary of a stale object |
|---|---|
| Spread, and the source lacks tags of the plan that the object should have | "...because the refill spread its old copy from Redis, which lacks the tag `product:103`" |
| Spread, and no such tag | "...because the refill spread its old copy from Varnish" |
| Not spread | No cause. For an object that the request does not name, the reason for choosing it stays as it is today |

The sentence starts with "This object was inspected" for an object that the request does not name, and with "This page is still stale" for the page of the request. The second start appears only when the refill spread that page.

The cause is not added to the conclusion of the report, because the trace prints that conclusion and its content must not change.

The first two rows and both starts can be tested. A planner in a test can alter the caches before it answers, so that the approval stays valid. Two probes did it with the page of product 108: with a Redis copy without `product:108`, and with a tag that only Akamai had.

### D5. Definitions

One list, in this order: Blast radius, Protected, Node, Fresh answer, Refill. Node and Fresh answer appear in every run with an inspection, whatever its state, and so whenever a summary uses them. Refill appears only after a refill. The text of Refill is the one that the author gave. After a partial failure there is no refill, so there is no definition, although the table has a column "Refilled" with zeros.

### D6. Measures with the reports closed

| | 1280×800 | 390×844 |
|---|---|---|
| Bottom of the decision buttons, product 108 and 114 | 609 px | 684 px |
| Bottom of the decision buttons, product 101 | 511 px | 533 px |
| Bottom of the decision buttons, product 103 | 535 px | 542 px |
| Lines of the summary, product 108 after approving | 1 | 2 |
| Lines of the summary, product 103 after approving | 4 | 7 |

The specs already require these buttons in view at both sizes. With a report open they can leave the window, which the request accepts.

### D7. Existing assertions that change

The existing tests ran against the prototype: 2 unit tests and 5 browser runs of 3 tests failed. With the changes of this table, all 220 unit tests and 82 browser tests passed. The two inverted assertions were tried later: the sentence without the phrase passed in both files, and the check that the phrase is absent was not written. The second list, of tests that would check less, was not tried.

| Test | Change | Why |
|---|---|---|
| `panel.test.ts`, "is explained with the number of the others when one of 29 was spread" | The expected sentence gains "from Redis, which lacks the tag product:103" | The summary now gives the cause |
| `panel.test.ts`, "follows the page of the request, and each term is defined once" | The exact list of terms gains `Refill` at the end | New definition |
| Same test | Inverted: the exact sentence ends without "No other stale object remains.", and a new check says that the panel does not contain "other stale object" | The number is given only when any remains (D9) |
| `inspection.spec.ts`, "the footprint, the limits and the terms need no trace" | It checks that the limits are hidden and announced by the control, opens the report, and then makes the same checks of visibility | "Limits in view" changes |
| Same test | `Node` and `Fresh answer` are expected in the panel and not in the region of the inspection, as an exact list with `Blast radius` when there is a plan | They moved (D5) |
| `inspection.spec.ts`, "after approving, only the collapsed report tells the old state", at both sizes | It opens the report before it looks for its heading | A heading in a closed report is not exposed |
| `inspection.spec.ts`, "a stale object that the request does not name is explained", at both sizes | It opens the report before it looks for its heading, and the expected sentence gains the cause | Both reasons above |
| Same test, at both sizes | Inverted: the exact sentence ends without "No other stale object remains.", and a new check says that the panel does not contain "other stale object" | The number is given only when any remains (D9) |

Some tests would keep passing and check less, because the text that they read is now hidden. They have to open the report first. No expected value changes:

- `inspection.spec.ts`: "an old copy in one node", "a missing field", "nothing to purge" and "a prepared scenario".
- `interface.spec.ts`: the states "completed with stale copies", "different copies", "incomplete copies", "cured copies, with the first report open" and "nothing to purge", for the checks of contrast and of sideways scroll. The closed state is checked too.

Everything else is new cases. Any other changed assertion is a finding for the review.

### D8. `plan-with-live-model`

**The deltas do not conflict.** That change modifies "The page explains itself" and "Runs that end without a plan" in `demo-interface`. This one modifies neither. Its additions go here in the new order:

| Addition | Place |
|---|---|
| Choice of planner, text of the request and notice about Anthropic | Outside the panel, with the scenarios (its D10) |
| Reason of a failed live run, and the action that runs the fake | Part 1: the title and its explanation |
| Answer contradicted by the verification, with the stale objects | Part 1: the explanation of a run without a plan |
| Model, calls, tokens, cost and time, or "no model" for the fake | One line after the definitions and right before the trace |

The cost goes last because it describes the run and not its result, and because higher up it would push the decision down.

**No requirement of that change needs an edit.** The author approved three edits to its other files, made together with this proposal:

1. `design.md`: a decision with the table above, D11.
2. `tasks.md`, task 3.1: refer to that decision.
3. `proposal.md` and `handoff.md`: name this change among those that go before it.

### D9. The number of other stale objects

The summary gives it only when any remains: "28 other stale objects remain", "1 other stale object remains", or nothing. The title already gives the total, so the reader loses no information. The author confirmed on 2026-12-30 the change of "The inspected stale object is explained", which asked for the number in every case.

Both sides are tested:

| Case | Scenario | Test |
|---|---|---|
| 28 others | "Several stale objects" | `panel.test.ts`, "is explained with the number of the others when one of 29 was spread" |
| 1 other | "One other stale object" | `panel.test.ts`, "is explained when none was spread", which does not change |
| None, one report | "Stale object that the refill spread" | `inspection.spec.ts`, "a stale object that the request does not name is explained" |
| None, two reports | "Two current reports" | `panel.test.ts`, "follows the page of the request, and each term is defined once" |

## Risks / Trade-offs

- **The limits are one action away.** → The control names them, in view, and the CDN and the nodes are still named in the conclusion.
- **Fewer details in view after choosing a scenario.** → That is the goal. The conclusion names every copy that is not equal.
- **The cause appears twice in `rename-103`**, in the summary and below the table. → One calculation gives both. Shortening the second is another change.
- **Tests that read hidden text.** → D7 lists them, and the reviewer checks them.
