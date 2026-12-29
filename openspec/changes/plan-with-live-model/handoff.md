# Handoff: plan-with-live-model

The proposal needs the approval of the author (G1), and `inspect-before-planning` has to be archived first.

Suggested model for the implementation: Sonnet, and Opus for sections 1 and 3: the first because errors there cost money, the second because the specification cannot settle the visual result. Work on the branch `feat/plan-with-live-model`.

## Implementer session

```text
Read AGENTS.md, docs/adr/0002-llm-access-and-spending-limits.md and the OpenSpec change at
openspec/changes/plan-with-live-model/ (proposal.md, design.md, specs/, tasks.md), then the
current specs in openspec/specs/. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Never ask for the key of the provider, read it or call the
provider: the tasks marked Author are not yours. Stop at 3.2 and at 4.2.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0002 and the OpenSpec change at openspec/changes/plan-with-live-model/.
Review the diff of the branch against main, requirement by requirement and scenario by
scenario. Look first for ways to spend more than the cap, to use the proxy as a general chat,
to make it reveal or log the key or the text of a visitor, and to reach the executor without
a human. Then report mismatches, scenarios without a test, scope beyond the non-goals, and any
test, threshold or lint rule that was weakened. Do not edit anything, and do not call the
provider. Order the findings by severity.
```
