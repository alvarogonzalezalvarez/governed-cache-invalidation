# Tasks: Governed cache invalidation by tags over MCP

Each task names the check that proves it is done.

Some tasks wait for the author: the ones checked in CI, which needs a push, the
acceptance of ADR 0002 and the deployment. They do not block the others. Do the part
that needs no author, leave the task unticked, continue with the next one and list it
in the final report. Section 1 is in this state.

## 1. Repository and workflow

- [x] Create the independent repository with OpenSpec, AGENTS.md and the human
  gates from the portfolio workflow. Check: `openspec validate --all --strict`
  passes in CI.
- [x] ADR: provider-independent LLM access and spending limits (required before
  any live model; v1 ships with the fake). It does not block the next sections.
  Check: ADR accepted by the author.

## 2. Simulated layers and catalogue

- [x] Synthetic eCommerce catalogue with deterministic seed, tags of different
  granularity and reset. With these first tests, add `pnpm test` to `pnpm verify`.
  Check: seed/reset unit tests.
- [x] Three in-memory layers with distinct purge semantics (tag purge, ban/xkey,
  tag-to-keys index). Check: layer semantics unit tests, including under-purge
  visibility.

## 3. MCP server and policy

- [x] MCP server with `inspect_tag`, `estimate_blast_radius`,
  `plan_invalidation` only. The SDK was only prototyped in Node, so first confirm
  that the in-memory client and server work in a real browser. Check: contract test
  asserts no execution tool is exposed and planning mutates nothing.
- [x] Deterministic policy: protected tags, blast-radius cap, tag cardinality,
  layer order, named rejection reasons. Check: policy unit tests per rule.

## 4. Gate, executor, trace

- [x] Approval UI showing plan, affected objects per layer and policy verdict.
  Add the build and the browser tests to CI. Check: browser test for approve and
  reject paths.
- [x] Idempotent executor (Redis → Varnish → Akamai) with simulated partial
  failure and safe retry. Check: partial-failure eval scenario.
- [x] Trace recording and rendering for executed and rejected runs. Check: trace
  completeness asserted in evals.

## 5. Evals and deployment

- [x] Eval suite with deterministic fake model: correct plan, over-purge blocked,
  protected tag blocked, under-purge detected, partial failure recovered, with
  precision / unnecessary objects / residual stale metrics. Check: suite runs in
  CI at zero LLM cost and fails on regression.
- [x] Deploy on its own subdomain; author creates DNS by hand (gate G4). Check:
  HTTP contract against the published address.

The portfolio case-study entry is not a task of this change. By decision of the author
(2026-12-28), it waits until the demo is presentable, as a separate change in
`ai-portfolio-platform` with its own gate G5.
