# cache-inspection Specification

## Purpose

Defines how a URL of the simulated shop is diagnosed: what plain code asks each cache layer, what it reports about every copy, which copies it created by asking, and what it could not find out.

## Requirements

### Requirement: Inspection by request

Given a URL of the shop, the inspection SHALL request it through the CDN and through the load balancer of Varnish, SHALL read the entries of Redis for it, and SHALL ask the shop directly for a fresh answer. It SHALL NOT read the contents of the CDN or of Varnish in any other way. It SHALL be deterministic code, without a model.

#### Scenario: Same state, same report

- **WHEN** the same URL is inspected twice, each time from the same starting state
- **THEN** both reports are identical

#### Scenario: Unknown URL

- **WHEN** the URL is not one of the shop
- **THEN** the inspection makes no request, stores no copy and reports that the URL is unknown

### Requirement: State of each copy

For each layer, and for each Varnish node that answered, the report SHALL state whether the object was cached before the inspection. For a copy that was cached, it SHALL give its tags and its age. For the CDN and Varnish it SHALL also give the time to live that the shop declares for that layer and the time that is left.

#### Scenario: Cached copy

- **WHEN** a Varnish node has held a copy for 2 hours and the shop declares 12 hours for Varnish
- **THEN** the report gives an age of 2 hours, a time to live of 12 hours and 10 hours left

#### Scenario: Copy that was not there

- **WHEN** a layer did not hold the object before the inspection
- **THEN** the report says that it was not cached, and gives no age for an earlier copy

### Requirement: Nodes behind the load balancer

The inspection SHALL tell the Varnish nodes apart by the id of the stored object, which differs in each node. It SHALL stop when it has seen both nodes, and SHALL make at most 8 requests to the balancer. When it has seen only one, the report SHALL say that the other is unknown and SHALL NOT describe Varnish as a whole.

#### Scenario: Both nodes seen

- **WHEN** the balancer sends the requests to both nodes
- **THEN** the report has one entry for each node

#### Scenario: One node never answers

- **WHEN** the balancer sends the 8 requests to the same node
- **THEN** the report describes that node, says that 1 of 2 nodes was seen, and its conclusion repeats it

### Requirement: Comparison with the fresh answer

The report SHALL classify each copy against the fresh answer as equal, different or incomplete. Different means that a field present in both has another value. Incomplete means that the shared fields are equal and the copy lacks fields that the fresh answer has. The report SHALL name the fields. When a copy has both problems it SHALL be classified as different and the missing fields SHALL be named too. The conclusion SHALL mention every copy that is not equal.

#### Scenario: Old copy in one node

- **WHEN** the page of product 108 is old in the CDN and in one Varnish node, and fresh in the other node and in Redis
- **THEN** the conclusion names the CDN and that node as different, with the field `name`, and the other two copies as equal

#### Scenario: Missing field

- **WHEN** the copies of the page of product 114 lack the field `sizeGuide` and match in all the others
- **THEN** they are reported as incomplete, not as equal, and the conclusion names the field

### Requirement: Footprint of the inspection

The report SHALL list every copy that this inspection stored, with its layer and node, and how it compares with the fresh answer. When a copy was stored by an earlier inspection, the report SHALL say so, and SHALL base it on the ids that the earlier inspection recorded, not on the age of the copy.

#### Scenario: Inspecting stores a copy

- **WHEN** a Varnish node does not hold the object and the inspection reaches that node
- **THEN** the report says that it was not cached before and that the inspection stored a copy there

#### Scenario: Copy from an earlier inspection

- **WHEN** the page of product 120 is inspected, and both Varnish copies were stored by an inspection made 2 hours earlier
- **THEN** the report attributes both copies to the earlier inspection

#### Scenario: Same age, other origin

- **WHEN** a copy has the same age as an earlier inspection but an id that it did not record
- **THEN** the report does not attribute the copy to that inspection

### Requirement: Limits of the diagnosis

The report SHALL state what it cannot know. It SHALL always say that the state of the CDN is that of the one edge server that answered.

#### Scenario: Limit of the CDN

- **WHEN** any URL of the shop is inspected
- **THEN** the report says that other edge servers may hold something else

### Requirement: Node numbers belong to one report

A report that numbers the Varnish nodes SHALL say, among its limits, that the numbers follow the order in which the nodes answered, and that the same number may be another node in another inspection.

#### Scenario: Limit of the node numbers

- **WHEN** any URL of the shop is inspected
- **THEN** the limits of the report say that its node numbers cannot be compared with those of another inspection
