# Handoff: plan-with-live-model

The author approved the proposal (G1) on 2026-12-29. The author approved the amendment (the wait, the time limit and what runs where: D12 and D13) on 2026-12-30, with its clarifications about who sets the limit, when it is fixed and the button to cancel. The second amendment of 2026-12-30 (the two steps with the live model and the reason "could not be reached": D14 and D15, tasks 2.7 and 3.4) was approved by the author on 2026-12-30, with its assumptions 16 to 24: a pending plan names its request, the proxy logs only the category of a provider error, and the held-out cases are repeated or reused only under the rules of D16. The changes that go before this one are archived, so the implementation can go on.

A third amendment (the VAT change: D17, assumptions 25 to 29, tasks 4.8 and 4.9) was approved by the author on 2026-12-30, after the first development report, with a precision about when a reference can be corrected (assumption 28).

The author approved the fixes of the eight points of the review (section 6 of `tasks.md`) on 2026-12-30, on the condition that nothing that the model receives in a normal run changes.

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

## Session that adjusts the instructions

It must be a new session, started after tasks 4.3 and 4.8, after the author has run the development cases again with the same instructions, and after the author has changed four held-out cases by hand. The session that wrote the cases knows them, so it cannot do this.

```text
Read AGENTS.md and, in openspec/changes/plan-with-live-model/, handoff.md, design.md (D7, D12, D16
and D17) and tasks 4.4 and 4.5. Adjust src/worker/instructions.ts with the development cases
(evals/cases.ts) and their reports.

You must not open evals/held-out.ts, anything in evals/reports/held-out/ or any other text that
tells what they hold: do not search in them, do not print them, do not read their git history
(evals/cases.ts held those cases too in its first commit, so do not read the history of that file
either) and do not read the transcripts of other sessions. Leave those paths out of every
search. If you see any of it by accident, stop and tell the author. You can run
pnpm test, whose output does not tell what the cases hold while it passes. If
tests/evals/held-out.test.ts fails, stop and tell the author, without looking for the cause.

Never ask for the key of the provider, read it or call the provider: the author runs the
evals. After each change of the instructions, stop so that the author can run the development
cases again. Do not change the cases, the judge, the thresholds or the policy. Stop at 4.5.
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
