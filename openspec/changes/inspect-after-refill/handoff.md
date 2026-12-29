# Handoff: inspect-after-refill

Pending: the author has not approved the proposal (G1) nor accepted ADR 0004.

Suggested model for the implementation: Sonnet. Work on the branch `feat/inspect-after-refill`.

## Implementer session

```text
Read AGENTS.md, ADR 0003, docs/adr/0004-inspect-again-after-the-refill.md and the OpenSpec
change at openspec/changes/inspect-after-refill/ (proposal.md, design.md, specs/, tasks.md),
then the current specs in openspec/specs/. Go on only if the proposal is approved (G1) and
ADR 0004 is accepted.

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 2.3 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0003, ADR 0004 and the OpenSpec change at
openspec/changes/inspect-after-refill/. Review the diff of the branch against main,
requirement by requirement and scenario by scenario. Report mismatches, scenarios without a
test, scope beyond the non-goals, any way for the agent or the MCP server to start an
inspection or to read the second report, any text that pairs the nodes of two inspections,
and any test, metric or lint rule that was weakened: the only assertions that may change are
those in the table of design D7. Do not edit anything. Order the findings by severity.
```
