# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: The page explains itself

Before any choice, the page SHALL say that an agent plans, a policy checks, a human
approves and only then the caches are purged, and that the agent has no tool that can
purge. It SHALL say that the shop and the caches are simulated, and that the model is
simulated unless the visitor chooses the live one.

#### Scenario: First view

- **WHEN** the page opens at 1280×800 or 390×844
- **THEN** the explanation, the statement of what is simulated and the first
  scenario are visible without scrolling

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
