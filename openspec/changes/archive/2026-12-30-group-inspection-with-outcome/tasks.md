# Tasks: Group the inspection with the outcome

Each task names the check that proves it is done. The proposal is approved (G1, 2026-12-30).

## 1. Cause and definitions

- [x] 1.1 Move the calculation of the cause to one function, and use it in the sentences about the refill (D4). Check: the existing tests of those sentences pass unchanged.
- [x] 1.2 Give the cause in the summary (D4), and update the sentence of `panel.test.ts` listed in D7. Check: a unit test per scenario of "Cause of a stale object in the summary" and "Order of the summary", with a planner that alters the caches where no request reaches the case.
- [x] 1.3 Give the number of other stale objects only when any remains (D9), and invert the assertion of `panel.test.ts` listed in D7 instead of deleting it. Check: unit tests require the exact number with 28 others and with 1, and that the panel does not contain "other stale object" when there is none.
- [x] 1.4 Put the definitions in one list and add Refill (D5), and update the list of terms of `panel.test.ts` listed in D7. Check: a test per scenario of "Refill is defined", and unit tests of the exact list of terms while a plan waits, after a rejection, after a partial failure, after a refill with and without an inspection, and without a plan, and a test per scenario of "Terms of the inspection are defined in view".

## 2. Order and control

- [x] 2.1 Group each summary with its control and its report, and set the order of D1 to D3. Check: a browser test per scenario of "Order of the result panel" at 1280×800 and 390×844, and a unit test of the run with two current reports.
- [x] 2.2 Style the control and its two texts (D2). Check: a browser test per scenario of "Report on demand", "Opening a report keeps the place" and "Controls named after their URL" that the page can reach, at both sizes, with the scroll position and the focused element before and after, the visible text of the control and its accessible name; and a unit test of the URL in each control of the run with two current reports.
- [x] 2.3 Update the existing browser tests as D7 lists, including those that would read hidden text, and invert the assertion about other stale objects instead of deleting it. Check: `pnpm test:browser` passes, the decision controls are in view in every scenario at both sizes, contrast and sideways scroll are checked with the reports open and closed, and no assertion outside D7 changed.
- [x] 2.4 Stop and show the author screenshots, on a phone and on a desktop, of product 108 before and after approving, and of product 103 after approving with the report closed and open. Check: the author accepts them.

## 3. Close

- [x] 3.1 Read the README and `AGENTS.md` for sentences about where the page shows the inspection. Check: none contradicts the new order.
- [x] 3.2 Run `pnpm verify`. Check: it passes.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- The author merges (G2) and deploys (G3).
