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
