# demo-interface Specification

## Purpose

Defines what a visitor of the demo sees and can do, so that someone without a platform
background can follow a run from the content change to its verified result.

## Requirements

### Requirement: The page explains itself

Before any choice, the page SHALL say that an agent plans, a policy checks, a human
approves and only then the caches are purged, and that the agent has no tool that can
purge. It SHALL say that the shop, the caches and the model are simulated.

#### Scenario: First view

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the explanation, the statement that everything is simulated and the first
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
- **THEN** the panel shows the tag `price:es`, 24 of 55 affected objects in each layer,
  their share next to the maximum of 25%, the 24 objects, and no approval control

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
- **THEN** its 24 objects appear once each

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

Choosing a scenario SHALL start it from its own starting state, whatever happened before.
That state is the initial shop with every object in each layer, although one Varnish node
may be empty, except for the scenarios that need a prepared one, which SHALL say what
happened before the run. Choosing a scenario SHALL
discard the previous run, including a plan that still waits for a decision, without purging
anything.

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

### Requirement: Vocabulary is defined

The page SHALL define tag, blast radius, protected and stale in one sentence each, as
text that does not depend on hovering. It SHALL say what the objects of the shop are and
how many there are of each kind.

#### Scenario: Before the first choice

- **WHEN** the page opens
- **THEN** it defines tag and stale, and breaks the 55 objects down into 24 product
  pages, 24 prices, 4 category listings, the home page, a banner and the checkout page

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

- **WHEN** the visitor chooses, approves, rejects or retries with the keyboard
- **THEN** the focus moves to the heading of the run panel

#### Scenario: Narrow screen

- **WHEN** any state of a run is shown at a width of 320 or 390 pixels
- **THEN** the page has no horizontal scroll

#### Scenario: Contrast

- **WHEN** any state of a run is shown in the light or the dark scheme
- **THEN** all its text has a contrast of at least 4.5:1 with its background, and the
  verdict and every stale layer are stated in words

### Requirement: Inspection report

When a run has an inspection, the panel SHALL show its conclusion before the plan, and SHALL offer one entry per layer and Varnish node with its state, age, time to live, comparison and origin. It SHALL state the footprint and the limits of the inspection as text. It SHALL define node and fresh answer in one sentence each.

#### Scenario: Old copy in one node

- **WHEN** the visitor chooses the request about product 108
- **THEN** the panel shows that the CDN and one Varnish node hold a different copy, and tells the two nodes apart

#### Scenario: Limits in view

- **WHEN** any report is shown
- **THEN** the limits are visible without opening the trace

### Requirement: Runs that end without a plan

When the planner answers without a plan, the panel SHALL show its reason or its question as the heading of the outcome, SHALL say that nothing was purged, and SHALL offer no approval. An answer that the inspection contradicts SHALL be shown as such, in words.

#### Scenario: Nothing to purge

- **WHEN** the visitor chooses the request about product 120
- **THEN** the panel says that no purge is needed and why, says that nothing was purged, and has no approval control

#### Scenario: Question

- **WHEN** the visitor chooses the request that names no product
- **THEN** the panel shows the question and has no approval control

### Requirement: The current inspection goes first

When a run has a second inspection, the panel SHALL show its conclusion and its report in the place of the first, titled as the state after the purge. It SHALL say that the inspection covers one URL and the verification every object. The first report SHALL stay available, collapsed and titled as the state before the purge, together with what happened before the run. The panel SHALL define each term once, and SHALL NOT pair the nodes of the two reports.

#### Scenario: After approving

- **WHEN** the plan for product 108 is approved and completes
- **THEN** the conclusion in view says that every copy found equals the fresh answer, and no text outside the collapsed report and the trace says that a copy is different or that a purge did not reach a node

#### Scenario: Purge that does not cure

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the heading says that verification found 1 object still stale, and the conclusion in view names the copies that are different

#### Scenario: Looking back

- **WHEN** the visitor opens the collapsed report, with a pointer or with the keyboard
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
