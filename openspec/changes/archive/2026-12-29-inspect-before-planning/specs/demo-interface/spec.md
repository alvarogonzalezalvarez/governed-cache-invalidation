# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: Every scenario starts clean

Choosing a scenario SHALL start it from its own starting state, whatever happened before.
That state is the initial shop and full caches, except for the scenarios that need a
prepared one, which SHALL say what happened before the run. Choosing a scenario SHALL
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
