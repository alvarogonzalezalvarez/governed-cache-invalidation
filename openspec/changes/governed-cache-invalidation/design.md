# Design: Governed cache invalidation by tags over MCP

## Context

The author invalidates cache by tags in production across three layers: Akamai
(outer CDN), Varnish (intermediate) and Redis (origin server cache). The demo
reproduces that topology with synthetic content and simulated layers so the
governance flow — propose, validate, approve, execute, verify — can be inspected
end to end without touching real infrastructure.

## Decisions

### D1. The agent plans; it never executes

The MCP server exposes `inspect_tag`, `estimate_blast_radius` and
`plan_invalidation` only. Execution is a separate component reachable solely from
the approval gate. Rationale: permission by tool surface survives prompt
injection and model error; permission by instruction does not.

### D2. Deterministic policy, not model judgement, guards the blast radius

Policy rules are plain code with unit tests: protected tags, maximum blast radius
as a share of cached objects, maximum tags per plan, mandatory layer order
(origin-side first — Redis, then Varnish, then Akamai — so an outer layer cannot
re-cache stale content from a lower layer that still holds it), and a rejection
reason for every blocked plan. The UI shows rejections; a demo that only shows
successes is marketing.

### D3. Simulated layers with distinct semantics

Each layer keeps its own tag index and purge semantics (tag purge, ban/xkey,
tag-to-keys set) so under-purge in one layer is observable in verification.
State is in memory, seeded deterministically, resettable from the UI. No
persistence: a visitor session cannot poison the next one.

### D4. Fake model in v1, live LLM in v2

Evals must be reproducible in CI at zero cost, so v1 plans come from a
deterministic fake behind the same interface a live model will use. V2 adds a
provider-independent LLM adapter after an ADR on access and spending limits
(hard cap per day, per-request token ceiling, kill switch).

### D5. Trace as a first-class artefact

Every run records request, MCP calls with arguments, plan, policy verdict,
approval decision, per-layer execution result and verification outcome. The trace
is rendered in the UI and asserted in evals. Without a trace there is no evidence,
only a claim.

## Risks

- **Tag governance is the real problem.** Inconsistent tagging between layers
  cannot be fixed by an agent; the demo must surface it (under-purge scenario),
  not hide it.
- **Scope creep towards real infrastructure.** Real Akamai/Varnish/Redis, auth or
  persistence would multiply cost without adding governance evidence. They stay
  out of v1 by spec, not by omission.
- **Spend.** Zero in v1 by construction; v2 is blocked until the ADR sets caps.

## Verification

- Unit tests for policy rules and layer semantics.
- Contract tests for the MCP tool surface (execution tool absent for the agent).
- Eval scenarios in CI with the fake model (see spec): correct plan, over-purge
  blocked, protected tag blocked, under-purge detected, partial failure retried
  idempotently.
- `openspec validate --all --strict` in CI, following the portfolio workflow.
