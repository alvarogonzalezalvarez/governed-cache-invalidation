# Spec Delta

## ADDED Requirements

### Requirement: A new price changes all that shows it

When a scenario changes the price of a product, the content of its page, of its Spanish price and of the listing of its category SHALL change. A change of the VAT rate SHALL do it for every product.

#### Scenario: Price of one product

- **WHEN** the scenario of the new price of product 101 starts
- **THEN** exactly 3 objects have changed: its page, its Spanish price and the shoes listing

#### Scenario: VAT rate

- **WHEN** the scenario of the VAT change starts
- **THEN** exactly 52 objects have changed: the 24 product pages, the 24 Spanish prices and the 4 category listings

### Requirement: Verified answer without a purge

When the planner answers that no purge is needed, verification SHALL look for stale objects in every layer after the answer, whether or not there was an inspection and whichever planner answered. If it finds any, the run SHALL be marked as contradicted by the verification and SHALL name the objects and their layers. The trace SHALL record the verification. Its result SHALL NOT be available to the agent, and it SHALL NOT mutate a layer.

#### Scenario: Wrong answer about a content change

- **WHEN** the price of product 101 has changed and the planner answers that no purge is needed
- **THEN** the run is marked as contradicted and names the 3 stale objects, in the three layers

#### Scenario: Right answer

- **WHEN** the planner answers that no purge is needed for the page of product 120
- **THEN** the verification finds no stale objects and the run is not marked as contradicted

#### Scenario: Question

- **WHEN** the planner answers with a question
- **THEN** no verification runs
