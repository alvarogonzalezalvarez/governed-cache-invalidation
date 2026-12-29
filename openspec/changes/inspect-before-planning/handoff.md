# Handoff: inspect-before-planning

The proposal needs the approval of the author (G1), and ADR 0003 needs to be accepted, before any implementation.

Suggested model for the implementation: Sonnet, and Opus for section 4, because the specification cannot settle the visual result. Work on the branch `feat/inspect-before-planning`.

## Implementer session

```text
Read AGENTS.md, docs/adr/0003-inspect-before-the-agent-plans.md and the OpenSpec change at
openspec/changes/inspect-before-planning/ (proposal.md, design.md, specs/, tasks.md), then the
current specs in openspec/specs/. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 4.2 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md, ADR 0003 and the OpenSpec change at openspec/changes/inspect-before-planning/.
Review the diff of the branch against main, requirement by requirement and scenario by
scenario. Report mismatches, scenarios without a test, scope beyond the non-goals, any way for
the inspector to see the layers without a request, any way for the agent or the MCP server to
start an inspection or reach the executor or the refill, and any test, metric or lint rule
that was weakened: the only assertions that may change are those in the table of design D8.
Do not edit anything. Order the findings by severity.
```
