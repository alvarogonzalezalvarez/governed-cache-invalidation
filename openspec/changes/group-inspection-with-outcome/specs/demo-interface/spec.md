# Spec Delta

## ADDED Requirements

### Requirement: Order of the result panel

The panel of a run SHALL show these parts in this order, before and after a decision, without those that do not apply:

1. The outcome, with its explanation.
2. The inspection: each current summary with its control right below, what an inspection covers, and the collapsed inspection from before the purge.
3. The plan, its blast radius, its objects and any pending decision.
4. The result in each cache, what the refill or the failure left, and any retry.
5. The definitions, and the trace.

#### Scenario: Decision pending

- **WHEN** the visitor chooses the request about product 108
- **THEN** the panel shows, in this order, the title, the summary of the inspection, its control, the plan, the blast radius, the controls to approve and to reject, and the trace

#### Scenario: After approving

- **WHEN** the plan for product 108 is approved and completes
- **THEN** the panel shows, in this order, the title, the summary of the inspection after the purge, its control, the collapsed inspection before the purge, the plan, the table of results, the sentence about the refill, and the trace

#### Scenario: Without an inspection

- **WHEN** the plan for product 101 completes
- **THEN** the plan follows the outcome, and the panel has no summary and no control of an inspection

#### Scenario: Without a plan

- **WHEN** the visitor chooses the request about product 120
- **THEN** the panel shows the title and its explanation, then the summary of the inspection and its control, and then the trace

### Requirement: Report on demand

Every report SHALL start closed, and SHALL be closed again when the run changes. Each current inspection of a known URL SHALL have its own control, right below its summary, which opens its full report in place. The control SHALL say "Show the inspection: copies, footprint and limits" while the report is closed, and "Hide the inspection: copies, footprint and limits" while it is open.

#### Scenario: Closing

- **WHEN** the visitor uses the control of an open report
- **THEN** the report is hidden, and the control says again what it shows

#### Scenario: Approving with a report open

- **WHEN** the visitor opens the report about product 108 and then approves the plan
- **THEN** the report of the inspection after the purge is closed

#### Scenario: Two current reports

- **WHEN** a run has two inspections after the refill
- **THEN** each summary is followed by its own control, and opening one leaves the other closed

### Requirement: Opening a report keeps the place

The control of a report SHALL work with a pointer and with the keyboard, and SHALL expose whether the report is open. Using it SHALL NOT move the scroll position, and SHALL leave the focus on the control.

#### Scenario: Opening with the keyboard

- **WHEN** the visitor focuses the control of the request about product 108 and presses Enter, at 1280×800 or 390×844
- **THEN** the report appears between the control and the plan, the control says that it hides the inspection and exposes that it is open, it keeps the focus, and the scroll position does not change

### Requirement: Controls named after their URL

The accessible name of the control of a report SHALL start with its visible text and SHALL end with the inspected URL. The URL SHALL NOT be part of the visible text.

#### Scenario: Name of a control

- **WHEN** the visitor chooses the request about product 108, and then opens the report
- **THEN** the accessible name of the control is "Show the inspection: copies, footprint and limits for /es/product/108" first and "Hide the inspection: copies, footprint and limits for /es/product/108" then, and the visible text is the same without "for /es/product/108"

#### Scenario: Two controls

- **WHEN** a run has two inspections after the refill
- **THEN** both controls have the same visible text, and each accessible name ends with the URL of its own inspection

### Requirement: Cause of a stale object in the summary

When an inspected object is stale because the refill spread an old copy of it, the summary SHALL say so, SHALL name the cache that the copy came from and, when that copy lacks tags of the plan that the object should have, SHALL name them. The cause SHALL be computed from the run, and SHALL be the same that the sentence about the refill gives. When the refill did not spread the object, the summary SHALL state no cause.

#### Scenario: Missing tag

- **WHEN** the plan for product 103 completes
- **THEN** the summary says, with the report closed, "This object was inspected because the refill spread its old copy from Redis, which lacks the tag product:103."

#### Scenario: Spread without a missing tag

- **WHEN** the refill spreads the page of product 108 from Varnish, and its copy there lacks no tag of the plan that the page should have
- **THEN** the summary says that the refill spread the old copy from Varnish, and names no tag

#### Scenario: Page that the request names

- **WHEN** the refill spreads the page of product 108 from Redis, whose copy lacks the tag `product:108`, in the run about that page
- **THEN** the summary says "This page is still stale because the refill spread its old copy from Redis, which lacks the tag product:108."

#### Scenario: Stale and not spread

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the summary names the copies that are different and states no cause

### Requirement: Order of the summary

The summary of a stale object that the request does not name SHALL give first the conclusion of the inspection, then the cause, and then the number of other stale objects when any remains.

#### Scenario: Three parts

- **WHEN** a plan for `product:103` completes after the change of the legal footer
- **THEN** the summary gives, in this order, the copies of the shoes listing that are different, that the refill spread its old copy from Redis, which lacks the tag `product:103`, and that 28 other stale objects remain

### Requirement: Terms of the inspection are defined in view

The panel SHALL define node and fresh answer in one sentence each, outside the reports, whenever a summary uses either term, also before there is a table of results.

#### Scenario: Terms with the report closed

- **WHEN** a run has an inspection and every report is closed, before a decision, after it or without a plan
- **THEN** the definitions of node and fresh answer are in the panel once each, and are not inside a report

#### Scenario: Terms before approving

- **WHEN** the visitor chooses the request about product 108, and its plan waits for a decision
- **THEN** the panel has no table of results, and defines node and fresh answer between the controls to approve and to reject and the trace

### Requirement: Refill is defined

When a refill has happened, and only then, the panel SHALL define refill once, next to the table of results and in the format of the other definitions. The definition SHALL NOT say that a refill stores fresh copies.

#### Scenario: After a refill

- **WHEN** the plan for product 101 or for product 103 completes
- **THEN** the panel defines refill once, as "The visits after a purge that make the caches store copies again, including an old one if a cache nearer the shop still holds it."

#### Scenario: Without a refill

- **WHEN** a plan waits for a decision, is rejected, or fails in one layer
- **THEN** the panel does not define refill

## MODIFIED Requirements

### Requirement: Inspection report

When a run has an inspection, the panel SHALL show its conclusion before the plan, and SHALL offer one entry per layer and Varnish node with its state, age, time to live, comparison and origin. It SHALL state the footprint and the limits of the inspection as text. The entries, the footprint and the limits SHALL be in the report that the control below the conclusion opens. It SHALL define node and fresh answer in one sentence each.

#### Scenario: Old copy in one node

- **WHEN** the visitor chooses the request about product 108
- **THEN** the conclusion in view says that the CDN and one Varnish node hold a different copy, and the opened report tells the two nodes apart

#### Scenario: Limits in view

- **WHEN** any run with an inspection is shown
- **THEN** a control in view announces the limits while the report is closed, and the limits are visible once it is opened, without opening the trace

### Requirement: The current inspection goes first

When a run has an inspection after the refill, its conclusion and report SHALL take the place of any made before the plan, titled as the state after the purge. The panel SHALL say that an inspection covers one URL and the verification every object. The earlier report SHALL stay available, collapsed and titled as the state before the purge, with what happened before the run. The panel SHALL define each term once, and SHALL NOT pair the nodes of two reports.

#### Scenario: After approving

- **WHEN** the plan for product 108 is approved and completes
- **THEN** the conclusion in view says that every copy found equals the fresh answer, and no text outside the collapsed report from before the purge and the trace says that a copy is different or that a purge did not reach a node, the closed report of the current inspection included. The title of the collapsed report from before the purge is part of it, and is in view while it is collapsed

#### Scenario: Purge that does not cure

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the heading says that verification found 1 object still stale, and the conclusion in view names the copies that are different

#### Scenario: Looking back

- **WHEN** the visitor opens the collapsed report from before the purge, with a pointer or with the keyboard
- **THEN** it shows the conclusion and the copies found before the purge, and what happened before the run

#### Scenario: Partial failure

- **WHEN** a layer fails during the execution for product 108
- **THEN** the panel keeps the first inspection, titled as made before planning

### Requirement: The inspected stale object is explained

When a stale object that the request does not name was inspected, the panel SHALL show the conclusion of that inspection, with its URL, and SHALL offer its report. It SHALL say why that object was inspected, telling an object that the refill spread from one that it did not, and SHALL give the number of the other stale objects only when any remains. When the page that the request names was inspected too, that page SHALL go first.

#### Scenario: Stale object that the refill spread

- **WHEN** the plan for product 103 completes
- **THEN** the conclusion in view is that of `/es/category/shoes` after the purge, the panel says that it was inspected because the refill spread its old copy and does not mention other stale objects, and the opened report shows tags with `product:103` for Akamai and without it for Redis

#### Scenario: Several stale objects

- **WHEN** a plan for `product:103` completes after the change of the legal footer
- **THEN** the panel says why the shoes listing was inspected, and that 28 other stale objects remain

#### Scenario: One other stale object

- **WHEN** a plan for `product:102` completes after the new price of product 101
- **THEN** the panel says why the page of product 101 was inspected, and that 1 other stale object remains

#### Scenario: Two current reports

- **WHEN** the content of the page of product 103 changes while the plan for product 108 waits, and the plan is approved and completes
- **THEN** the panel shows first the page of product 108, with every copy equal, and then that of product 103, says that this one was inspected because it is still stale, does not mention other stale objects, and defines each term once

#### Scenario: Nothing else to explain

- **WHEN** the plan for product 101 or for product 108 completes
- **THEN** the panel shows no inspection of a page that the request does not name
