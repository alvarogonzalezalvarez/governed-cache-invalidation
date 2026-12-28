# cache-invalidation Specification

## Purpose

Defines the governed flow by which a natural-language request becomes a
tag-based cache invalidation across three simulated layers (Akamai-style CDN,
Varnish-style intermediate cache, Redis-style origin cache): the agent proposes,
a deterministic policy validates, a human approves, an idempotent executor purges,
and verification proves the result.

## ADDED Requirements

### Requirement: Agent can plan but never execute

The MCP server SHALL expose only read/plan tools (`inspect_tag`,
`estimate_blast_radius`, `plan_invalidation`). No tool reachable by the agent
SHALL mutate any cache layer.

#### Scenario: Tool surface

- **WHEN** the MCP tool list is requested
- **THEN** it contains the three read/plan tools and no execution tool

#### Scenario: Planning does not mutate

- **WHEN** a plan is produced for any set of tags
- **THEN** every layer holds exactly the objects it held before planning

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
- **THEN** all layers end purged of the plan's tags and no object outside the
  plan is removed

### Requirement: Verification and trace

Every request SHALL start from a change to the content of the catalogue. An object
in a layer is stale when the content version it holds is older than the current
version in the catalogue. After execution, verification SHALL report residual stale
objects per layer.
Every run SHALL produce a trace containing the request, MCP calls, plan, policy
verdict, approval decision, per-layer results and verification outcome.

#### Scenario: Stale object

- **WHEN** the content of a cached object changes in the catalogue and one layer is
  not purged of that object
- **THEN** verification reports that object as stale in that layer

#### Scenario: Under-purge detected

- **WHEN** a tag exists in a lower layer but not in the plan
- **THEN** verification reports the residual stale objects and names the layer

#### Scenario: Trace completeness

- **WHEN** a run finishes, whether executed or rejected
- **THEN** its trace contains every step that occurred, in order

### Requirement: Deterministic evals

The eval suite SHALL run in CI with a deterministic fake model at zero LLM cost
and SHALL cover: correct plan, over-purge blocked, protected tag blocked,
under-purge detected, partial failure recovered. Each eval SHALL report plan
precision, unnecessarily affected objects and residual stale content.

#### Scenario: Eval regression

- **WHEN** a change makes any eval scenario fail
- **THEN** CI fails and names the scenario and the metric that regressed
