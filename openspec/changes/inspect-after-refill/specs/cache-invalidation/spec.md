# Spec Delta

## ADDED Requirements

### Requirement: Inspection after the refill

When an execution completes and the request named a URL, the demo SHALL inspect the same URL once more, after the refill and before the last verification. It SHALL NOT do so after a partial failure, a rejection, an outdated approval or a run without a plan. The second report SHALL NOT be available to the agent.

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

- **WHEN** a layer fails during the execution for product 108, and a retry completes it
- **THEN** there is no second inspection after the failure, and there is one after the retry

#### Scenario: Out of reach of the agent

- **WHEN** a run with a second inspection finishes
- **THEN** the trace has no MCP call after the approval, and `read_inspection` never returned the second report

## MODIFIED Requirements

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

- **WHEN** a second inspection runs
- **THEN** the trace has it, with its report, between the refill and the last verification,
  and tells it apart from the first
