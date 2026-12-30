# Tasks: Explain what is in view

Each task names the check that proves it is done. The proposal is approved (G1, 2026-12-30).

## 1. Definitions

- [x] 1.1 Write the browser test of the rule (D4), with the partial failure of each layer among its states, before changing the code. Check: it fails only with the two failures of D4, and the output is kept for the summary.
- [x] 1.2 Choose the definitions by the text in view, with the minimums of D3, and update the two lists of `panel.test.ts` in D5. Check: the test of 1.1 passes, a unit test covers each form of D4 and a term that is only inside something closed, and a unit test per scenario of "Refill is defined" and of "Nodes without an inspection" requires the exact list of terms.

## 2. Starting point and control

- [x] 2.1 Move "Before this run" (D1), and add the checks of D5 to "a prepared scenario". Check: a browser test per scenario of "The starting point is in view", at 1280×800 and 390×844, that counts the text in the whole panel, and the order of the scenarios "Decision pending" and "Without a plan" of "Order of the result panel".
- [x] 2.2 Add to the control of the collapsed inspection what it hides (D2), and update the assertion of `inspection.spec.ts` in D5. Check: a browser test per scenario of "The earlier inspection announces what it hides", at both sizes, with the visible text, the accessible name, the open state, the focus and the scroll position.
- [x] 2.3 Run the browser tests. Check: `pnpm test:browser` passes, the decision controls are in view in every scenario at both sizes, and no assertion outside D5 changed.
- [x] 2.4 Stop and show the author screenshots, on a phone and on a desktop, of product 108 before and after approving, of product 120, and of product 101 after approving. Check: the author accepts them.

## 3. Close

- [x] 3.1 Read the README and `AGENTS.md` for sentences about what the panel shows. Check: none contradicts this change.
- [x] 3.2 Run `pnpm verify`. Check: it passes.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- Archive the change once every task is ticked.
- The author merges (G2) and deploys (G3).
