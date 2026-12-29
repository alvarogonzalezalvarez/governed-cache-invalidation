# Spec Delta

## ADDED Requirements

### Requirement: The starting point is in view

When a run has an inspection and something happened before the run, the panel SHALL say what happened at the start of the part of the inspection, right above its summary and outside its report, while the inspection made before the plan is the current one. Once an inspection made after a refill takes its place, the panel SHALL say it only in the collapsed inspection from before the purge. It SHALL NOT say it twice.

#### Scenario: Before a decision

- **WHEN** the visitor chooses the request about product 108, 114 or 120
- **THEN** with the report closed, the text that starts with "Before this run:" is visible above the summary of the inspection, and is in the panel once, also when the report is opened

#### Scenario: Controls still in view

- **WHEN** the visitor chooses the request about product 108 or 114 at 1280×800 or 390×844
- **THEN** the verdict, the text about what happened before the run, the tags of the plan and the controls to approve and to reject are visible without scrolling

#### Scenario: Without a plan

- **WHEN** the visitor chooses the request about product 120 at 1280×800 or 390×844
- **THEN** the reason, the text about what happened before the run, the summary of the inspection and its control are visible without scrolling

#### Scenario: After a purge

- **WHEN** the plan for product 108 or for product 114 is approved and completes
- **THEN** the text is in the panel once, inside the collapsed inspection from before the purge, and is not visible until that one is opened

#### Scenario: Nothing was purged

- **WHEN** the visitor rejects the plan for product 108
- **THEN** the text stays visible above the summary of the inspection, and is in the panel once

#### Scenario: Partial failure

- **WHEN** a layer fails during the execution for product 108
- **THEN** the text stays visible above the summary of the inspection made before planning, and is in the panel once

### Requirement: The earlier inspection announces what it hides

The control of the collapsed inspection from before the purge SHALL show its title and then what it does: "Show the inspection: copies, footprint and limits" while it is closed, and "Hide the inspection: copies, footprint and limits" while it is open. Its accessible name SHALL differ from that of every other control.

#### Scenario: Closed and open

- **WHEN** the plan for product 108 completes, and then the visitor opens the inspection from before the purge
- **THEN** its control says "Inspection before the purge: 2 of 4 cached copies did not match the shop. Show the inspection: copies, footprint and limits" first, and the same with "Hide" in place of "Show" then

#### Scenario: Accessible name

- **WHEN** the plan for product 108 completes
- **THEN** the accessible name of that control is its visible text followed by "for /es/product/108", and differs from the name of the control of the current inspection

#### Scenario: Opening it with the keyboard

- **WHEN** the visitor focuses that control and presses Enter, at 1280×800 or 390×844
- **THEN** the inspection opens, the control keeps the focus and exposes that it is open, and the scroll position does not change

### Requirement: Definitions follow the visible text

When a text in view in the panel uses blast radius, protected, node, fresh answer or refill, in any form of the word, the panel SHALL define that term in view, once, whatever part of the panel uses it and whoever wrote it. The text SHALL only choose among fixed definitions, and SHALL NOT change their words. A text inside something closed SHALL NOT count as in view.

#### Scenario: Nodes without an inspection

- **WHEN** the plan for product 101 completes
- **THEN** the panel says that each visit reached one of the two Varnish nodes, and defines blast radius, node and refill, in this order, and not fresh answer

#### Scenario: Every scenario

- **WHEN** any scenario of the page is chosen, and its plan is approved, rejected by the visitor, or fails in any layer, before and after its retry
- **THEN** in each of those states, every term of the glossary that a text in view uses is defined in view, once

#### Scenario: Something is opened

- **WHEN** the visitor opens every report, the collapsed objects and the trace in any of those states
- **THEN** every term of the glossary that is now in view is defined in view, once

## MODIFIED Requirements

### Requirement: Order of the result panel

The panel of a run SHALL show these parts in this order, before and after a decision, without those that do not apply:

1. The outcome, with its explanation.
2. The inspection: each current summary with its control right below, what an inspection covers, and the collapsed inspection from before the purge.
3. The plan, its blast radius, its objects and any pending decision.
4. The result in each cache, what the refill or the failure left, and any retry.
5. The definitions, and the trace.

#### Scenario: Decision pending

- **WHEN** the visitor chooses the request about product 108
- **THEN** the panel shows, in this order, the title, what happened before the run, the summary of the inspection, its control, the plan, the blast radius, the controls to approve and to reject, and the trace

#### Scenario: After approving

- **WHEN** the plan for product 108 is approved and completes
- **THEN** the panel shows, in this order, the title, the summary of the inspection after the purge, its control, the collapsed inspection before the purge, the plan, the table of results, the sentence about the refill, and the trace

#### Scenario: Without an inspection

- **WHEN** the plan for product 101 completes
- **THEN** the plan follows the outcome, and the panel has no summary and no control of an inspection

#### Scenario: Without a plan

- **WHEN** the visitor chooses the request about product 120
- **THEN** the panel shows the title and its explanation, then what happened before the run, the summary of the inspection and its control, and then the trace

### Requirement: Refill is defined

When a text in view in the panel uses refill in any form, the column "Refilled" of the table of results included, and only then, the panel SHALL define refill once, with the other definitions and in their format. The definition SHALL NOT say that a refill stores fresh copies.

#### Scenario: After a refill

- **WHEN** the plan for product 101 or for product 103 completes
- **THEN** the panel defines refill once, as "The visits after a purge that make the caches store copies again, including an old one if a cache nearer the shop still holds it."

#### Scenario: Without a refill

- **WHEN** a plan for product 101 waits for a decision or is rejected, so that no text in view uses the term
- **THEN** the panel does not define refill

#### Scenario: After a partial failure

- **WHEN** a plan fails in one layer
- **THEN** the panel says that no refill has run and has the column "Refilled", and defines refill once with the same words
