# Handoff: group-inspection-with-outcome

The author approved the proposal (G1) on 2026-12-30, with the adjustments that `proposal.md` records.

The author also confirmed that the number of other stale objects is given only when any remains (design D9). Nothing is pending.

This change goes before `plan-with-live-model`. Suggested model for the implementation: Sonnet, because the order, the texts and the measures are fixed here and the author checks the visual result at task 2.4. Work on the branch `feat/group-inspection-with-outcome`.

## Implementer session

```text
Read AGENTS.md, ADR 0003, ADR 0004, ADR 0005 and the OpenSpec change at
openspec/changes/group-inspection-with-outcome/ (proposal.md, design.md, specs/, tasks.md,
handoff.md), then the current specs in openspec/specs/. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 2.4 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0003, ADR 0004, ADR 0005 and the OpenSpec change at
openspec/changes/group-inspection-with-outcome/. Review the diff of the branch against main,
requirement by requirement and scenario by scenario. Report mismatches, scenarios without a
test, scope beyond the non-goals, a cause that is written by hand or stated when the run does
not show it, a summary and a sentence about the refill that disagree, any change in the policy,
the executor, the MCP tools, the answers of the fake, what is inspected, the text of the
reports or the content of the trace, and any test or lint rule that was weakened: the only
existing assertions that may change are those in design D7, and no test may read a closed
report as if it were in view. Do not edit anything. Order the findings by severity.
```
