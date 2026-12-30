# cache-invalidation Specification

## Purpose

Defines the governed flow by which a natural-language request becomes a
tag-based cache invalidation across three simulated layers (Akamai-style CDN,
Varnish-style intermediate cache, Redis-style origin cache): the agent proposes,
a deterministic policy validates, a human approves, an idempotent executor purges,
and verification proves the result.

## Requirements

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

### Requirement: Deterministic policy verdict

Every plan SHALL receive a policy verdict before approval is possible. The policy
SHALL reject plans that touch a protected tag, exceed the maximum blast radius,
exceed the maximum number of tags, or purge layers in an order that could
re-cache stale content from a lower layer. Every rejection SHALL name the rule
and the offending tag or value.

#### Scenario: Over-purge blocked

- **WHEN** a plan's estimated blast radius exceeds the configured maximum
- **THEN** the verdict is rejection, the reason names the blast radius, and
  approval is not offered

#### Scenario: Protected tag blocked

- **WHEN** a plan includes a protected tag
- **THEN** the verdict is rejection naming that tag

### Requirement: Blast radius per layer

The blast radius SHALL be measured per layer, as the share of the objects in that
layer that the plan would purge. A plan SHALL exceed the maximum when any single
layer does.

#### Scenario: One layer over the maximum

- **WHEN** a plan stays under the maximum in two layers and exceeds it in the third
- **THEN** the verdict is rejection and the reason names that layer and its value

### Requirement: Human approval gate

Execution SHALL start only after a human approves a plan whose policy verdict is
acceptance. The approval view SHALL show the tags, the affected objects per layer
and the policy verdict. An approval SHALL be valid only for the exact plan shown,
and only while the layers hold what they held when the plan was made; the retry of
a partial failure SHALL NOT need a new approval.

#### Scenario: Rejected plan cannot execute

- **WHEN** a plan is rejected by policy or by the human
- **THEN** no layer is mutated and the trace records the rejection

#### Scenario: Outdated approval

- **WHEN** a plan is approved after the layers have changed since it was made
- **THEN** no layer is mutated and a new plan is required

### Requirement: Idempotent layered execution

After approval, the executor SHALL purge Redis first, then Varnish, then Akamai.
Re-running the same approved plan SHALL leave the layers in the same state as
running it once. A simulated partial failure in one layer SHALL be retryable
without purging already-purged layers again.

#### Scenario: Partial failure recovered

- **WHEN** one layer fails during execution and the executor retries
- **THEN** all layers end the execution purged of the plan's tags, before any refill, and
  no object outside the plan is removed

#### Scenario: Approved plan run again after the refill

- **WHEN** an approved plan that has completed is executed again after the refill
- **THEN** no layer is mutated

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
  inspections, MCP calls, plan or other outcome, policy verdict, approval decision, per-layer
  results, refill and verification outcomes

#### Scenario: Refill in the trace

- **WHEN** a refill runs
- **THEN** the trace records, for each layer, the objects it stored and where each copy
  came from, and ends with a second verification

#### Scenario: Inspection in the trace

- **WHEN** a request names a URL
- **THEN** the trace has the inspection, with its report, before the first MCP call

#### Scenario: Second inspection in the trace

- **WHEN** one or two inspections run after the refill
- **THEN** the trace has each of them, with its URL and its report, between the refill and the
  last verification, and tells them apart from one made before the plan

### Requirement: Deterministic evals

The eval suite SHALL run in CI with a deterministic fake model at zero LLM cost
and SHALL cover: correct plan, over-purge blocked, protected tag blocked,
under-purge detected, partial failure recovered. Each eval SHALL report plan
precision, unnecessarily affected objects, residual stale content and, when a refill
runs, stale content after the refill.

#### Scenario: Eval regression

- **WHEN** a change makes any eval scenario fail
- **THEN** CI fails and names the scenario and the metric that regressed

#### Scenario: Under-purge measured before and after the refill

- **WHEN** the under-purge eval runs
- **THEN** it reports 1 stale copy after the execution and 3 after the refill

### Requirement: Refill after a completed purge

After an execution completes, the demo SHALL simulate one visit to each purged object.
A visit SHALL enter through Akamai and continue to Varnish, Redis and the shop until one
of them holds the object, and every layer that it passed SHALL store the copy it got.
The refill SHALL NOT run after a partial failure, a rejection or an outdated approval.

#### Scenario: Correct plan ends fresh

- **WHEN** the plan for product 101 is approved and its execution completes
- **THEN** each layer holds 55 objects again and none of them is stale

#### Scenario: Stale copy spreads from the origin side

- **WHEN** the plan for product 103 is approved and its execution completes
- **THEN** each layer holds 55 objects, and the shoes listing is stale in all three
  because Varnish and Akamai copied it from Redis

#### Scenario: No refill before the retry completes

- **WHEN** one layer fails during execution
- **THEN** no object is stored in any layer until a retry completes the execution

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

### Requirement: Inspection after the refill

When an execution completes and the request named a URL, the demo SHALL inspect the same URL once more, after the refill and before the last verification, whether or not anything is stale. No inspection SHALL run after a partial failure, a rejection, an outdated approval or a run without a plan. No report made after the refill SHALL be available to the agent.

#### Scenario: Old copy cured

- **WHEN** the plan for product 108 is approved and its execution completes
- **THEN** the second report says that every copy found equals the fresh answer, in the CDN, both Varnish nodes and Redis

#### Scenario: Purge that does not cure

- **WHEN** a planner answers the request about product 108 with a plan for `product:109`, and the plan is approved and completes
- **THEN** the second report names the CDN and one Varnish node as different, and the last verification reports the page of product 108 as stale in Varnish and Akamai

#### Scenario: Copy of the first inspection that survives

- **WHEN** a planner answers the request about product 114 with a plan for `product:115`, and the plan is approved and completes
- **THEN** the second report attributes to an earlier inspection the Varnish copy that the first one stored

#### Scenario: Node that the refill did not reach

- **WHEN** the plan of the fake for product 108 or for product 114 completes
- **THEN** the second report says that one Varnish node held no copy and that this inspection stored one there

#### Scenario: Request without a URL

- **WHEN** the plan for product 101 completes
- **THEN** the run has no inspection

#### Scenario: Partial failure and retry

- **WHEN** a layer fails during the execution for product 108 or for product 103, and a retry completes it
- **THEN** there is no inspection between the failure and the retry, and there is one after the refill that follows the retry

#### Scenario: Out of reach of the agent

- **WHEN** a run with an inspection after the refill finishes
- **THEN** the trace has no MCP call after the approval, and `read_inspection` never returned a report made after the refill

### Requirement: Inspection of a stale object

When an execution completes and verification finds stale objects, none of which is the URL that the request names, the demo SHALL inspect one of them, after the refill and any inspection of that URL, and before the last verification. It SHALL choose the first, in a fixed order, of those that the refill spread or, if it spread none, of all of them. The same run SHALL always give the same choice. There SHALL be at most two inspections after the refill.

#### Scenario: Stale object that the refill spread

- **WHEN** the plan for product 103 is approved and its execution completes
- **THEN** the run has one inspection, that of `/es/category/shoes`, which finds every copy different, and the tags that it gives for the Redis entry lack `product:103` while those of the CDN include it

#### Scenario: Several stale objects

- **WHEN** a plan for `product:103` completes after the change of the legal footer, which leaves 29 stale objects
- **THEN** the only object inspected is the shoes listing, which is the one that the refill spread

#### Scenario: Several stale objects and none spread

- **WHEN** a planner answers the new price of product 101 with a plan for `product:102`, and the plan is approved and completes
- **THEN** the only object inspected is the page of product 101, and the result is the same each time that the run is repeated

#### Scenario: The stale object is the page of the request

- **WHEN** a plan for `product:109` completes in the run about product 108
- **THEN** the run has one inspection after the refill, that of the page of product 108

#### Scenario: Another object changes while the plan waits

- **WHEN** the content of the page of product 103 changes while the plan for product 108 waits for approval, and the plan is then approved and completes
- **THEN** the run has two inspections after the refill: first that of the page of product 108, where every copy equals the fresh answer, and then that of the page of product 103, where every copy is different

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
