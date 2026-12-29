# Design: Explain what is in view

## Context

`reportBody` prints "Before this run", so it is hidden with the report. `previousView` has only a title as its control. `definitionsView` decides each definition from the state of the run: Node and Fresh answer only with an inspection, Refill only after a refill.

A throwaway prototype on a copy of the current code, served with the local Workers runtime, gave the measures and the test results below.

## Goals / Non-Goals

**Goals:** one place for each fact in each state; one wording for what a report hides; a rule about definitions that a test can check.

**Non-Goals:** new state in the session, new fields in the trace or in the reports, script for opening and closing.

## Decisions

### D1. Place of "Before this run"

| State | Current inspection | Place |
|---|---|---|
| Waiting, rejected by the visitor, outdated, without a plan | Before planning | Above its summary |
| Partial failure | Before planning | Above its summary |
| Completed, also after a retry | After the refill | In the collapsed inspection, as its first line |

The rule in code is one condition that exists already: whether there is an earlier inspection (`previous`). It is not a check of the status, so the text cannot be in both places or in none.

It goes inside the region of the inspection and before the conclusion. The panel gives the starting point, then what was found. Alternative: outside the region, as a part of its own. Rejected because it would add a part to the order of the panel.

### D2. Control of the collapsed inspection

The two controls share the function that writes "Show...", "Hide..." and the hidden URL, and the same rule of the style sheet shows the right one. The title stays as text directly in the `summary`, before those words, in the colour that it has today. The added words have the colour of the main control.

In the prototype, Chromium gave this name while closed: "Inspection before the purge: 2 of 4 cached copies did not match the shop. Show the inspection: copies, footprint and limits for /es/product/108". It said "Hide" once open. Opening with the keyboard kept the focus and the scroll position at both sizes.

### D3. The visible text chooses the definitions

`panelView` builds every part before the definitions. One function reads the text in view of those parts and of the heading: all of it, except what is inside a closed `details`, whose `summary` does count. Everything starts closed, so when the panel is drawn that means only the `summary`. Each term has the forms of D4, and is defined when one of them is in that text.

| Term | Defined when |
|---|---|
| Blast radius | The text uses it, or there is a plan |
| Protected | The text uses it |
| Node | The text uses it, or there is an inspection |
| Fresh answer | The text uses it, or there is an inspection |
| Refill | The text uses it |

The three minimums come from requirements that do not change: "Vocabulary is defined", "Inspection report" and "Terms of the inspection are defined in view". A prototype that used the text alone lost Blast radius in the 4 accepted plans and in the one for the checkout page, Node in product 120, and Fresh answer in product 103 after approving and in product 114 before it. The minimums also cover the terms of a report that the visitor opens later, without script that follows it.

The list, its order, its place and its texts do not change. The text only selects entries of that fixed list. It never adds to a definition, and it goes to the page as text, never as HTML, as `h` already does.

Alternative: conditions on the state of the run. Rejected by the author, because it would not cover texts that do not exist today, such as those of a live model.

### D4. The test of the rule

A browser test, because only the browser knows what is in view. It reads every visible text of the panel, heading included, and leaves out what is inside a closed `details` and the names of the terms. For each term it searches these forms, without regard to case:

| Term | Forms |
|---|---|
| Blast radius | blast radius |
| Protected | protected |
| Node | node, nodes |
| Fresh answer | fresh answer, fresh answers |
| Refill | refill, refills, refilled |

The test has its own copy of the forms, so that a form lost in the code does not disappear from the test too. For each form found, its definition has to be visible, once. The test also fails if the panel defines a term without forms in this table, so that a new term cannot escape it.

It goes through the 9 scenarios of the page. For those with an accepted plan: waiting, rejected by the visitor, failed in each of the 3 layers, retried, and approved. Each state is read as it appears and again with everything open.

Against the current code, the prototype of this test found two failures and no other:

| State | Term | Text that uses it |
|---|---|---|
| Product 101, completed, also after a retry | Node | "Each visit reached one of the two Varnish nodes" |
| Every plan that fails in one layer (101, 103, 108 and 114) | Refill | "no refill has run", and the column "Refilled" |

A prototype with Node after a refill and Refill after a partial failure had no failure left. A second prototype, read by a unit test, listed what the text alone chooses in every scenario: with the minimums of D3, the definitions are the same as in the first one.

### D5. Existing assertions that change

The existing tests ran against the prototype. 2 of 240 unit tests and 1 of 108 browser tests failed. The HTTP contract tests did not run, because no header changes.

| Test | Change | Why |
|---|---|---|
| `panel.test.ts`, "are those of the panel, in one list out of the reports: a refill" | The exact list goes from `Blast radius, Refill` to `Blast radius, Node, Refill` | The sentence about the refill uses "nodes" |
| `panel.test.ts`, the same test: "a partial failure" | The exact list gains `Refill` at the end | Decided by the author: the panel says that no refill has run |
| `inspection.spec.ts`, "the title of the collapsed report counts the copies that did not match" | The exact text of the control goes on after the title, with the new words and the URL. It stays an exact comparison | The control now says what it hides |

No other expected value changes. The fake element of `panel.test.ts` has to offer what the function of D3 reads, which is a helper and not an assertion. One test would keep passing and check less, so it gains checks:

- `inspection.spec.ts`, "a prepared scenario says what happened before, and runs the same twice": it opens the report before it looks for "Before this run". It has to find the text before opening it, and only once after.

Everything else is new cases. Any other changed assertion is a finding for the review.

### D6. `plan-with-live-model`

Five edits in its documents, made together with this proposal. The author asked for the last one when approving it. None changes a requirement.

1. `tasks.md`, 2.2: the instructions ask the model to group independent queries in one call, because a run has only 4. A recorded shape with several tool calls in one answer joins the check.
2. `tasks.md`, 4.4: count and report how many runs end in "too many steps".
3. `tasks.md`, 3.1: the browser test of "Text that asks for something else" also checks the inspection after the refill when the purge does not cure the page.
4. `proposal.md` and `handoff.md`: name this change among those that go before it.
5. `tasks.md`, 2.5: a test with an injected planner whose text uses "node" and "refill" in a run where the fake does not lead to their definitions. It goes at the end of section 2, so that no other task changes its number.

### D7. Measures with the reports closed

Bottom edge, in pixels from the top of the window, right after choosing the scenario:

| | 1280×800, today | 1280×800, new | 390×844, today | 390×844, new |
|---|---|---|---|---|
| Decision buttons, product 108 | 609 | 666 | 684 | 766 |
| Decision buttons, product 114 | 609 | 666 | 684 | 766 |
| Decision buttons, product 101 | 511 | 511 | 533 | 533 |
| Decision buttons, product 103 | 535 | 535 | 542 | 542 |
| Control of the inspection, product 120, which has no buttons | 191 | 248 | 449 | 449 |

"Before this run" takes 2 lines on a desktop and 3 on a phone for the three products. In product 120 the browser scrolls to a different place on a phone, so its control ends at the same height.

## Risks / Trade-offs

- **78 px are left below the buttons on a phone.** → Another system font could use up part of them. The browser tests already require the buttons in view for every scenario at both sizes.
- **A live model writes free text.** → D3 covers what the panel shows of it when it is drawn, and task 2.5 of `plan-with-live-model` tests it. A term that is only in the arguments of a tool call would appear when the visitor opens the trace, without its definition. No scenario of the page does this.
- **The forms of each term are written by hand, in the code and in the test.** → A synonym escapes both. The test fails for a term without forms.
- **The conclusion of a report opened from before the purge repeats words of the summary.** → It is so today, and it is not part of this change.
