# Proposal: Explain what is in view

## Why

With every report closed, the panel hides where the scenario starts, uses "nodes" in a run that never defines the word, and has a control that does not say what it opens. The reader needs all three to follow a run without opening anything.

## What Changes

- **"Before this run" in view.** It goes above the summary of the inspection until an inspection made after a refill replaces the first one. Then it is where it is today, in the collapsed inspection from before the purge. It is never in both places.
- **The collapsed inspection says what it hides.** Its control keeps its title and adds the words of the main control: "Inspection before the purge: 2 of 4 cached copies did not match the shop. Show the inspection: copies, footprint and limits". When open, it says "Hide the inspection: ...".
- **Definitions follow the visible text.** When any text in view in the panel uses a term of its glossary, the panel defines it. The visible text decides, and not the state of the run, so the rule also covers texts that do not exist today. Two failures were found, and both are fixed:
  - After a refill in a run without an inspection, as with product 101, "Node" was not defined.
  - After a partial failure, "Refill" was not defined, although the panel says "no refill has run" and has a column "Refilled".
- **A test of that rule** in every scenario, before and after each decision.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-interface`: the starting point in view, the control of the earlier inspection, the rule about definitions, and refill defined by that rule.

## Non-goals

- Any change in the policy, the executor, the MCP tools, the answers of the fake, what is inspected, the content of the trace or the text of the definitions.
- Any change in the order of the parts of the panel. "Before this run" becomes the start of the part of the inspection.
- Any change in the requirements of `plan-with-live-model`.

## No ADR

ADR 0003, 0004 and 0005 decide who inspects, when, and which URLs. This change moves one sentence, adds words to one control and chooses the definitions by the text in view. It changes none of those decisions and is easy to undo.

## Decided by the author before this proposal (2026-12-30)

1. **Refill is also defined after a partial failure.** The general rule asked for it, and the requirement "Refill is defined" forbade it. The requirement changes.
2. **After a partial failure, "Before this run" stays in view**, although some cache may be purged already, because the inspection in view is still the one made before the plan.

## Decisions approved by the author (G1, 2026-12-30)

1. **Which words count as a use of a term.** Its plural and its close forms count: "nodes", and "Refilled" in the table. The definitions of tag and stale belong to the page and not to the panel, so the rule does not cover them.
2. **"In view" means shown in the panel and not inside something closed.** It does not mean visible without scrolling, as in the current requirement about node and fresh answer.
3. **The accessible name of the collapsed inspection also ends with its URL**, "for /es/product/108", because "Controls named after their URL" asks it of the control of a report. It differs from the name of the main control because it starts with its own title.
4. **A full stop joins the title and the new words** in that control. It takes 2 lines on a desktop and 4 on a phone.
5. **That control does not announce "Before this run"**, which it also hides after a purge, because the request asks for the same words as the main control.
6. **The edits of `plan-with-live-model`** listed in `design.md`, D6, are made together with this proposal.
7. **"Refill is defined" follows the general rule**: a text in view that uses the term, the column "Refilled" included. The completed refill and the partial failure are scenarios of the rule, not the list of cases allowed.
8. **The text in view chooses the definitions**, and not the state of the run. Two minimums that the current specs require stay, whatever the text says: Blast radius with a plan, and Node and Fresh answer with an inspection. The author confirmed them after the prototype showed that the text alone would remove those definitions.
9. **The text of a model only decides which fixed definitions are shown.** It never adds to their content and is never read as HTML. `plan-with-live-model` gains a task that tests it.

The author added 7, 8 and 9 when approving.

## Assumptions

- `plan-with-live-model` starts after this change is archived.

This change states no facts about the author.

## Impact

- `src/ui/views.ts`: the place of "Before this run", the control and the choice of the definitions.
- `src/ui/styles.css`: the control of the collapsed inspection.
- `tests/unit/panel.test.ts` and `tests/browser/inspection.spec.ts`. `design.md`, D5, lists every existing assertion that changes.
- No new dependency. It needs a deployment (G3) and no DNS change.
