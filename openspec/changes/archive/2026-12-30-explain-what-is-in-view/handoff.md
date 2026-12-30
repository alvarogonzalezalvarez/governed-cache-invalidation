# Handoff: explain-what-is-in-view

The author approved the proposal (G1) on 2026-12-30, with the precisions that `proposal.md` records as decisions 7, 8 and 9. Nothing is pending.

This change goes before `plan-with-live-model`. Suggested model for the implementation: Sonnet, because the places, the texts and the measures are fixed here and the author checks the visual result at task 2.4. Work on the branch `feat/explain-what-is-in-view`.

## Implementer session

```text
Read AGENTS.md and the OpenSpec change at openspec/changes/explain-what-is-in-view/
(proposal.md, design.md, specs/, tasks.md, handoff.md), then the current specs in
openspec/specs/. The proposal is approved (G1).

Implement tasks.md in order, one section at a time, and tick a task only when its check
passes. The non-goals are binding. Stop at task 2.4 and show the screenshots to the author.
```

## Reviewer session

```text
Read AGENTS.md and the OpenSpec change at openspec/changes/explain-what-is-in-view/. Review
the diff of the branch against main, requirement by requirement and scenario by scenario.
Report mismatches, scenarios without a test, scope beyond the non-goals, a state where "Before
this run" is missing or appears twice, a term in view without its definition, a definition
chosen by the state of the run beyond the minimums of design D3, a text that adds to a
definition or is read as HTML, a test of that
rule that reads hidden text or skips a scenario, any change in the policy, the executor, the
MCP tools, the answers of the fake, what is inspected, the content of the trace or the order
of the panel, and any test or lint rule that was weakened: the only existing assertions that
may change are those in design D5. Do not edit anything. Order the findings by severity.
```
