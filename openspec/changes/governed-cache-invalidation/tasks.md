# Tasks: Governed cache invalidation by tags over MCP

Each task names the check that proves it is done.

## 1. Repository and workflow

- [ ] Create the independent repository with OpenSpec, AGENTS.md and the human
  gates from the portfolio workflow. Check: `openspec validate --all --strict`
  passes in CI.
- [ ] ADR: provider-independent LLM access and spending limits (required before
  any live model; v1 ships with the fake). It does not block the next sections.
  Check: ADR accepted by the author.

## 2. Simulated layers and catalogue

- [ ] Synthetic eCommerce catalogue with deterministic seed, tags of different
  granularity and reset. Check: seed/reset unit tests.
- [ ] Three in-memory layers with distinct purge semantics (tag purge, ban/xkey,
  tag-to-keys index). Check: layer semantics unit tests, including under-purge
  visibility.

## 3. MCP server and policy

- [ ] MCP server with `inspect_tag`, `estimate_blast_radius`,
  `plan_invalidation` only. Check: contract test asserts no execution tool is
  exposed and planning mutates nothing.
- [ ] Deterministic policy: protected tags, blast-radius cap, tag cardinality,
  layer order, named rejection reasons. Check: policy unit tests per rule.

## 4. Gate, executor, trace

- [ ] Approval UI showing plan, affected objects per layer and policy verdict.
  Check: browser test for approve and reject paths.
- [ ] Idempotent executor (Redis → Varnish → Akamai) with simulated partial
  failure and safe retry. Check: partial-failure eval scenario.
- [ ] Trace recording and rendering for executed and rejected runs. Check: trace
  completeness asserted in evals.

## 5. Evals and deployment

- [ ] Eval suite with deterministic fake model: correct plan, over-purge blocked,
  protected tag blocked, under-purge detected, partial failure recovered, with
  precision / unnecessary objects / residual stale metrics. Check: suite runs in
  CI at zero LLM cost and fails on regression.
- [ ] Deploy on its own subdomain; author creates DNS by hand (gate G4). Check:
  HTTP contract against the published address.
- [ ] Portfolio case-study entry linking to the demo (separate change in
  `ai-portfolio-platform`). Check: author approves the case-study text (gate G5).
