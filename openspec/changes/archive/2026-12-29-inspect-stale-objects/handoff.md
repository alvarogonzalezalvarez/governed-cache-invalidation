# Handoff: inspect-stale-objects

The author approved the proposal (G1) and accepted ADR 0005 on 2026-12-29.

This change goes before `plan-with-live-model`. Suggested model for the implementation: Sonnet. Work on the branch `feat/inspect-stale-objects`.

## Implementer session

```text
Read AGENTS.md, ADR 0003, ADR 0004, docs/adr/0005-inspect-a-stale-object-after-the-refill.md
and the OpenSpec change at openspec/changes/inspect-stale-objects/ (proposal.md, design.md,
specs/, tasks.md), then the current specs in openspec/specs/. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 3.3 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0003, ADR 0004, ADR 0005 and the OpenSpec change at
openspec/changes/inspect-stale-objects/. Review the diff of the branch against main,
requirement by requirement and scenario by scenario. Report mismatches, scenarios without a
test, scope beyond the non-goals, any inspection before the plan that did not exist, more than
two inspections after the refill, a choice that can differ between two equal runs, any way for
the agent to read a report made after the refill, any change in the policy, the executor, the
MCP tools, the answers of the fake or the layout of the trace, and any test, metric or lint
rule that was weakened: the only assertions that may change are those in the table of design
D7. Do not edit anything. Order the findings by severity.
```
