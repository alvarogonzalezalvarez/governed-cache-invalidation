# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
