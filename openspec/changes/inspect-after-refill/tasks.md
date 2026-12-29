# Tasks: Inspect after the refill

Each task names the check that proves it is done. Start only when the author has approved the proposal and accepted ADR 0004.

## 1. Session and report

- [ ] 1.1 Add the line about node numbers to the limits (D5). Check: a unit test of the inspector for each prepared starting state.
- [ ] 1.2 Give each inspection of the trace its moment, and run the second one between the refill and the last verification (D1, D2). Check: a session test per scenario of "Inspection after the refill", with an injected planner for the two plans that do not cure, and "Second inspection in the trace".
- [ ] 1.3 Update the steps of the two evals of D7. Check: `pnpm test` passes and no other existing assertion changed.

## 2. Interface

- [ ] 2.1 Show the second inspection first and the first one collapsed (D4). Check: a browser test per scenario of "The current inspection goes first", at 1280×800 and 390×844, and no repeated id or definition in the page. The page has no way to inject a planner, so "Purge that does not cure" is a unit test of the heading and of the choice of the report in view.
- [ ] 2.2 Correct the sentences about the refill and the first view (D6). Check: a unit test for each combination of the two kinds of old copies, a browser test with product 101 and with the first view, and `grep -ri "full and fresh" src/` finds nothing.
- [ ] 2.3 Stop and show the author screenshots of product 108 after approving, on a phone and on a desktop, with the first report closed and open. Check: the author accepts them.

## 3. Close

- [ ] 3.1 Update the README and the line of `AGENTS.md` about the session, which say that the inspection runs before the agent plans. Check: both mention the second inspection, and the README links ADR 0004.
- [ ] 3.2 Run `pnpm verify`. Check: it passes.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- The author merges (G2) and deploys (G3).
