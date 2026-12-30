# Handoff: plan-with-live-model

The author approved the proposal (G1) on 2026-12-29. The author approved the amendment (the wait, the time limit and what runs where: D12 and D13) on 2026-12-30, with its clarifications about who sets the limit, when it is fixed and the button to cancel. The second amendment of 2026-12-30 (the two steps with the live model and the reason "could not be reached": D14 and D15, tasks 2.7 and 3.4) was approved by the author on 2026-12-30, with its assumptions 16 to 20: a pending plan names its request, the proxy logs only the category of a provider error, and the held-out cases are repeated only after runs that could not reach the model. The changes that go before this one are archived, so the implementation can go on.

Suggested model for the implementation: Sonnet, and Opus for sections 1 and 3: the first because errors there cost money, the second because the specification cannot settle the visual result. Work on the branch `feat/plan-with-live-model`.

## Implementer session

```text
Read AGENTS.md, docs/adr/0002-llm-access-and-spending-limits.md,
docs/adr/0005-inspect-a-stale-object-after-the-refill.md and the OpenSpec change at
openspec/changes/plan-with-live-model/ (proposal.md, design.md, specs/, tasks.md), then the
current specs in openspec/specs/. The proposal and
both amendments are approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Never ask for the key of the provider, read it or call the
provider: the tasks marked Author are not yours. Stop at 3.5, 4.2 and 4.5.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0002, ADR 0005 and the OpenSpec change at
openspec/changes/plan-with-live-model/. Review the diff of the branch against main,
requirement by requirement and scenario by scenario. Look first for ways to spend more than
the cap, to use the proxy as a general chat, to make it reveal or log the key, the text of
a visitor or the message of the provider, to extend the time limit of a run from the browser, to reach the executor without
a human, and for a late answer to change a run. Then report mismatches, scenarios without a
test, scope beyond the non-goals, and any test, threshold or lint rule that was weakened. Do not edit anything, and do not call the provider. Order the
findings by severity.
```
