# Handoff: improve-demo-presentation

The proposal needs the approval of the author (G1) before any implementation.

Suggested model for the implementation: Opus, because the specification cannot settle the
visual design. Work on the branch `feat/improve-demo-presentation`.

## Implementer session

```text
Read AGENTS.md, then the OpenSpec change at openspec/changes/improve-demo-presentation/
(proposal.md, design.md, specs/, tasks.md) and the current spec at
openspec/specs/cache-invalidation/spec.md. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 3.3 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md and the OpenSpec change at openspec/changes/improve-demo-presentation/.
Review the diff of the branch against main, requirement by requirement and scenario by
scenario, using the specs of the change. Report mismatches, scenarios without a test, scope
beyond the non-goals, any way for the agent or the MCP server to reach the executor or the
refill, and any test, metric or lint rule that was weakened: the only assertions that may
change are those in the table of design D8. Do not edit anything. Order the findings by
severity.
```
