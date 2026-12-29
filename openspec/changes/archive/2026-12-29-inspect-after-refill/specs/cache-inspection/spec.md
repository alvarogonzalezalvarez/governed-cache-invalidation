# Spec Delta

## ADDED Requirements

### Requirement: Node numbers belong to one report

A report that numbers the Varnish nodes SHALL say, among its limits, that the numbers follow the order in which the nodes answered, and that the same number may be another node in another inspection.

#### Scenario: Limit of the node numbers

- **WHEN** any URL of the shop is inspected
- **THEN** the limits of the report say that its node numbers cannot be compared with those of another inspection
