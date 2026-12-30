# demo-interface Specification

## Purpose

Defines what a visitor of the demo sees and can do, so that someone without a platform
background can follow a run from the content change to its verified result.

## Requirements

### Requirement: The page explains itself

Before any choice, the page SHALL say that an agent plans, a policy checks, a human
approves and only then the caches are purged, and that the agent has no tool that can
purge. It SHALL say that the shop and the caches are simulated, and that the model is
simulated unless the visitor chooses the live one.

#### Scenario: First view

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the explanation, the statement of what is simulated and the first
  scenario are visible without scrolling

### Requirement: Run panel without searching

One panel SHALL show the current run. Its heading SHALL state the outcome so far, and
SHALL come before the details of the plan. The panel SHALL come into view when its run
changes, so that the visitor does not have to look for the result.

#### Scenario: Choosing a scenario

- **WHEN** the visitor chooses a scenario that ends in a plan at 1280×800 or 390×844
- **THEN** the policy verdict, the reasons of a rejection and the tags of the plan are
  visible without scrolling

#### Scenario: Choosing a scenario without a plan

- **WHEN** the visitor chooses a scenario that ends without a plan at 1280×800 or 390×844
- **THEN** the reason or the question is visible without scrolling

#### Scenario: Deciding

- **WHEN** a plan is accepted by the policy at 1280×800 or 390×844
- **THEN** the controls to approve and to reject are visible without scrolling, together
  with the verdict

#### Scenario: Reading the result

- **WHEN** the visitor approves a plan at 1280×800 or 390×844
- **THEN** the verification outcome is visible without scrolling and the approval
  controls are gone

### Requirement: Rejected plans show what was attempted

A plan rejected by the policy SHALL show the same information as an accepted one: its
tags, its layer order, the affected objects, and the share of each layer next to the
maximum. It SHALL also name every rule that it breaks, and offer no approval.

#### Scenario: Blast radius exceeded

- **WHEN** the visitor chooses the VAT change
- **THEN** the panel shows the tag `price:es` and the tags of the four categories, 52 of 55
  affected objects in each layer, their share next to the maximum of 25%, the 52 objects,
  the blast radius as the only broken rule, and no approval control

#### Scenario: Protected tag

- **WHEN** the visitor chooses the checkout change
- **THEN** the panel names `page:checkout` as a protected tag and shows the affected
  object, and no approval control

### Requirement: Affected objects are listed once

The panel SHALL list each affected object once, with a readable title and its key. When
the layers do not hold it under the same tags, the entry SHALL name the layers that the
plan does not reach. A list of more than six objects SHALL start collapsed, with its
count visible.

#### Scenario: Same objects in every layer

- **WHEN** the plan for product 101 is shown
- **THEN** its three objects appear once each, with title and key

#### Scenario: One layer differs

- **WHEN** the plan for product 103 is shown
- **THEN** the shoes listing appears once and is marked as not reached in Redis

#### Scenario: Long list

- **WHEN** the visitor opens the collapsed list of the VAT plan
- **THEN** its 52 objects appear once each

### Requirement: Result per layer

After an execution, the panel SHALL show for each layer how many objects were purged,
how many were refilled, how many it holds and how many are stale. When a refill spreads
a stale copy, the panel SHALL name the object and the layer it came from.

#### Scenario: Fresh result

- **WHEN** the plan for product 101 completes
- **THEN** each layer shows 3 purged, 3 refilled, 55 held and 0 stale

#### Scenario: Spread of a stale copy

- **WHEN** the plan for product 103 completes
- **THEN** each layer shows 55 held and 1 stale, and the panel says that the shoes
  listing came from Redis

#### Scenario: Partial failure

- **WHEN** a layer fails during execution
- **THEN** the panel names the failed layer, says that no refill has run, and offers a
  retry without a new approval

### Requirement: Every scenario starts clean

Every run SHALL start from the starting state of its own scenario, whatever happened before.
That state is the initial shop with every object in each layer, although one Varnish node
may be empty, except for the scenarios that need a prepared one, which SHALL say what
happened before the run. Starting a run SHALL discard the previous one, including a plan
that still waits for a decision, without purging anything. With the fake, choosing a
scenario SHALL start its run.

#### Scenario: After a rejected plan

- **WHEN** the visitor chooses the VAT change and then approves the plan for product 101
- **THEN** the plan affects 3 of 55 objects and the verification reports no stale objects

#### Scenario: Same scenario twice

- **WHEN** the visitor completes the plan for product 101 and chooses it again
- **THEN** the new plan affects 3 of 55 objects in each layer

#### Scenario: Undecided plan

- **WHEN** a plan waits for a decision and the visitor chooses another scenario
- **THEN** the panel shows only the new run, made on its own starting state

#### Scenario: Prepared scenario twice

- **WHEN** the visitor chooses the request about product 120 twice
- **THEN** both reports attribute the Varnish copies to the same earlier inspection

#### Scenario: Undecided plan and the live model

- **WHEN** a plan waits for a decision, and the visitor chooses the live model and another scenario
- **THEN** the plan still waits, attributed to its own request, and can be approved or rejected until the visitor sends the text

### Requirement: Vocabulary is defined

The page SHALL define tag, blast radius, protected and stale in one sentence each, as
text that does not depend on hovering, and SHALL define each term once. The definitions of
tag and stale SHALL come before the scenarios, together with one sentence that says how many
objects the shop has, and that each is copied in three caches so that the shop answers fast. The page SHALL say what the
objects of the shop are and how many there are of each kind.

#### Scenario: Before the first choice

- **WHEN** the page opens
- **THEN** it defines tag and stale, and breaks the 55 objects down into 24 product
  pages, 24 prices, 4 category listings, the home page, a banner and the checkout page

#### Scenario: Words before the scenarios

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the sentence "55 objects, each copied in three caches so that the shop answers fast"
  and the definitions of tag and stale come before the first scenario, and all of them are visible without scrolling, the scenario included

#### Scenario: With a plan

- **WHEN** a plan is shown
- **THEN** the panel defines blast radius with its maximum of 25%, and a plan with a
  protected tag also defines protected

### Requirement: Trace on demand

The panel SHALL offer the complete trace of the run, collapsed until the visitor opens
it. The trace SHALL stay available for rejected runs.

#### Scenario: Opening the trace

- **WHEN** the visitor opens the trace of an executed or rejected run
- **THEN** it lists every step that occurred, in order

### Requirement: Usable by keyboard, on a phone and in both colour schemes

Every action SHALL work with the keyboard, without losing the focus. The page SHALL NOT
scroll sideways on a narrow screen. Text SHALL have a contrast of at least 4.5:1 in the
light and dark schemes, and no state SHALL be told by colour alone.

#### Scenario: Focus after an action

- **WHEN** the visitor starts a run, approves, rejects or retries with the keyboard
- **THEN** the focus moves to the heading of the run panel

#### Scenario: Focus after choosing what happened

- **WHEN** the live model is chosen and the visitor chooses a scenario with the keyboard, which starts no run
- **THEN** the focus stays on that scenario

#### Scenario: Narrow screen

- **WHEN** any state of a run is shown at a width of 320 or 390 pixels
- **THEN** the page has no horizontal scroll

#### Scenario: Contrast

- **WHEN** any state of a run is shown in the light or the dark scheme
- **THEN** all its text has a contrast of at least 4.5:1 with its background, and the
  verdict and every stale layer are stated in words

### Requirement: Inspection report

When a run has an inspection, the panel SHALL show its conclusion before the plan, and SHALL offer one entry per layer and Varnish node with its state, age, time to live, comparison and origin. It SHALL state the footprint and the limits of the inspection as text. The entries, the footprint and the limits SHALL be in the report that the control below the conclusion opens. It SHALL define node and fresh answer in one sentence each.

#### Scenario: Old copy in one node

- **WHEN** the visitor chooses the request about product 108
- **THEN** the conclusion in view says that the CDN and one Varnish node hold a different copy, and the opened report tells the two nodes apart

#### Scenario: Limits in view

- **WHEN** any run with an inspection is shown
- **THEN** a control in view announces the limits while the report is closed, and the limits are visible once it is opened, without opening the trace

### Requirement: Runs that end without a plan

When the planner answers without a plan, the panel SHALL show its reason or its question as the heading of the outcome, SHALL say that nothing was purged, and SHALL offer no approval. An answer that the inspection or the verification contradicts SHALL be shown as such, in words, and SHALL NOT look like a success.

#### Scenario: Nothing to purge

- **WHEN** the visitor chooses the request about product 120
- **THEN** the panel says that no purge is needed and why, says that nothing was purged, and has no approval control

#### Scenario: Question

- **WHEN** the visitor chooses the request that names no product
- **THEN** the panel shows the question and has no approval control

#### Scenario: Wrong answer without an inspection

- **WHEN** the agent answers that no purge is needed for the new price of product 101
- **THEN** the panel says that verification found 3 stale objects and names them, says that nothing was purged, and has no approval control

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

### Requirement: No claim of full or fresh caches that is not true

The page SHALL NOT say that every cache is full. After a refill, the panel SHALL say that each visit reached one of the two Varnish nodes, and that the other stores its own copy when a request reaches it. It SHALL name each old copy that the refill spread, and SHALL give the number of the other stale objects, which the plan did not reach. It SHALL say that every copy is fresh only when there are none of either.

#### Scenario: First view

- **WHEN** the page opens
- **THEN** the panel says that every cached copy is fresh, and does not say that the caches are full

#### Scenario: Correct plan

- **WHEN** the plan for product 101 completes
- **THEN** the panel says that every copy is fresh, and that the other Varnish node stores its own copy when a request reaches it

#### Scenario: Old copies that did not spread

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the panel says that the plan did not reach 1 stale object, and does not say that every copy is fresh

#### Scenario: Old copies of both kinds

- **WHEN** a plan for `product:103` completes after the change of the legal footer
- **THEN** the panel says that the shoes listing spread from Redis, and that the plan did not reach 28 other stale objects

### Requirement: The step of the inspector is conditional

The steps at the top of the page SHALL start with the inspector, which diagnoses if the request names a page. That step SHALL read as a branch and not as one more fixed stage: it SHALL state its condition in words and SHALL have a dashed border, which no other step has.

#### Scenario: Reading the steps

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the first step says "Inspector diagnoses, if the request names a page", has a dashed border, and is visible without scrolling, and the other five steps follow in their order without a border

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

### Requirement: Title of the collapsed report

The title of the collapsed report SHALL say how many cached copies did not equal the fresh answer, and out of how many. It SHALL count only the copies that existed before that inspection, and SHALL NOT mention node numbers.

#### Scenario: Summary in the title

- **WHEN** the plan for product 108 or for product 114 completes
- **THEN** the title of the collapsed report is "Inspection before the purge: 2 of 4 cached copies did not match the shop" for product 108, and gives 3 of 3 for product 114, whose inspection stored the fourth copy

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

### Requirement: What runs in the browser

The page SHALL say that everything runs in the browser only while the fake is chosen and
the panel does not show a live run. While the live model is chosen, or the panel shows a
live run, it SHALL say instead that the shop, the caches, the tools, the policy, the
approval, the purge and the verification run in the browser, and that the text of the
request and the results of the tools that the agent calls are sent to Anthropic, where the
model runs.

#### Scenario: Live model chosen

- **WHEN** the visitor chooses the live model
- **THEN** before any text is sent, the page says what runs in the browser and what is sent
  to Anthropic, and no text says that everything runs in the browser

#### Scenario: Back to the fake with a live run in the panel

- **WHEN** a live run has ended and the visitor chooses the fake without starting a run
- **THEN** the page still says what was sent to Anthropic, and says that everything runs in
  the browser only when a run of the fake takes the place of the live one

### Requirement: A pending plan names its request

While a plan waits for a decision, the panel SHALL show the text of the request that it answers, next to the plan and to the controls to approve and to reject. In a live run it SHALL be the text that was sent. It SHALL be shown literally, and SHALL NOT change until the plan is decided or another run starts.

#### Scenario: Another scenario is chosen

- **WHEN** a plan of one scenario waits for a decision, and the visitor chooses the live model and another scenario
- **THEN** the plan is the same, the panel still shows the text of the request that the plan answers, and approving it purges what that plan says

#### Scenario: Text of the visitor

- **WHEN** the plan of a live run waits for a decision, and the visitor edits the text again
- **THEN** the panel shows the text that was sent, and not the one in the editor
