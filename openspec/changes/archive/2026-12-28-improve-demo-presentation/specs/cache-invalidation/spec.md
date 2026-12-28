# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

Every request SHALL start from a content change in the catalogue. An object in a layer is
stale when its content version is older than the current one in the catalogue.
Verification SHALL report residual stale objects per layer after execution, and again
after a refill. Every run SHALL produce a trace containing the request, MCP calls, plan,
policy verdict, approval decision, per-layer results, refill and verification outcomes.

#### Scenario: Stale object

- **WHEN** the content of a cached object changes in the catalogue and one layer is
  not purged of that object
- **THEN** verification reports that object as stale in that layer

#### Scenario: Under-purge detected

- **WHEN** a tag exists in a lower layer but not in the plan
- **THEN** the verification after the execution reports the residual stale objects and
  names the layer

#### Scenario: Trace completeness

- **WHEN** a run finishes, whether executed or rejected
- **THEN** its trace contains every step that occurred, in order

#### Scenario: Refill in the trace

- **WHEN** a refill runs
- **THEN** the trace records, for each layer, the objects it stored and where each copy
  came from, followed by a second verification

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
