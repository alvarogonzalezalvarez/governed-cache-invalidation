# Spec Delta

## ADDED Requirements

### Requirement: Two Varnish nodes count as one layer

Varnish SHALL have two nodes behind a load balancer. The Varnish layer holds an object when either node does, and an object is stale in the layer when either node holds a stale copy. A purge of the layer SHALL reach both nodes. Objects SHALL be counted once per layer, whatever the number of nodes that hold them.

#### Scenario: Purge reaches both nodes

- **WHEN** an approved plan is executed
- **THEN** neither node holds an object with the tags of the plan before the refill

#### Scenario: Stale in one node only

- **WHEN** one node holds an old copy and the other a fresh one
- **THEN** verification reports the object as stale in Varnish, once

### Requirement: Outcomes without a plan

Besides a plan, the planner SHALL be able to answer that no purge is needed, with a reason, or to ask one question. Neither SHALL mutate a layer, reach the policy or offer an approval. When the answer is that no purge is needed and the inspection found a copy that is different or incomplete, the run SHALL be marked as contradicted by the inspection, and SHALL name those copies.

#### Scenario: Nothing to purge

- **WHEN** the visitor asks whether the page of product 120 is old, and every copy equals the fresh answer
- **THEN** the run ends without a plan, says that no purge is needed, and no layer changes after the inspection

#### Scenario: Not enough information

- **WHEN** the request says that a product has a new price and does not say which
- **THEN** the run ends with a question about the product, and without a plan

#### Scenario: Contradicted answer

- **WHEN** a planner answers that no purge is needed and the inspection found a different copy
- **THEN** the run is marked as contradicted by the inspection and names the copy

### Requirement: Evals of the inspection scenarios

The eval suite SHALL also cover, with the fake model: old copy in one node, missing field,
copies of an earlier inspection, and question to the visitor. An eval without a plan SHALL
report its outcome instead of the plan metrics.

#### Scenario: Old copy in one node

- **WHEN** the plan for the page of product 108 is approved and completes
- **THEN** the eval reports no stale copies after the execution and none after the refill

#### Scenario: A tag wider than the change

- **WHEN** only the page of product 114 has changed and the plan uses the tag `product:114`
- **THEN** the eval reports 3 affected objects in each layer, of which 2 are unnecessary

#### Scenario: Eval without a plan

- **WHEN** the evals of product 120 and of the unnamed product run
- **THEN** they report "no purge needed" and "question", and no plan precision

## MODIFIED Requirements

### Requirement: Agent can plan but never execute

The MCP server SHALL expose only read/plan tools (`inspect_tag`,
`estimate_blast_radius`, `plan_invalidation`, `read_inspection`). No tool reachable by the
agent SHALL mutate any cache layer. `read_inspection` SHALL return the report of the
inspection that the application already ran, or say that there is none, and SHALL NOT start one.

#### Scenario: Tool surface

- **WHEN** the MCP tool list is requested
- **THEN** it contains the four read/plan tools and no execution tool

#### Scenario: Planning does not mutate

- **WHEN** a plan is produced for any set of tags
- **THEN** every layer holds exactly the objects it held before planning

#### Scenario: Reading the inspection does not mutate

- **WHEN** the agent calls `read_inspection` any number of times
- **THEN** every layer and node holds exactly the copies it held before the first call

### Requirement: Verification and trace

Every request SHALL start from a content change in the catalogue, except one that only asks
to check a URL. An object in a layer is stale when its content version is older than the
current one in the catalogue. Verification SHALL report residual stale objects per layer after
execution, and again after a refill. Every run SHALL produce a trace containing each step that
occurred, from the request to the last verification.

#### Scenario: Stale object

- **WHEN** the content of a cached object changes in the catalogue and one layer is
  not purged of that object
- **THEN** verification reports that object as stale in that layer

#### Scenario: Under-purge detected

- **WHEN** a tag exists in a lower layer but not in the plan
- **THEN** the verification after the execution reports the residual stale objects and
  names the layer

#### Scenario: Trace completeness

- **WHEN** a run finishes, whether executed, rejected or ended without a plan
- **THEN** its trace contains every step that occurred, in order, among them the request,
  inspection, MCP calls, plan or other outcome, policy verdict, approval decision, per-layer
  results, refill and verification outcomes

#### Scenario: Refill in the trace

- **WHEN** a refill runs
- **THEN** the trace records, for each layer, the objects it stored and where each copy
  came from, followed by a second verification

#### Scenario: Inspection in the trace

- **WHEN** a request names a URL
- **THEN** the trace has the inspection, with its report, before the first MCP call
