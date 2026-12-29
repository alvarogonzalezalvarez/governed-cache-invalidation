# Spec Delta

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
