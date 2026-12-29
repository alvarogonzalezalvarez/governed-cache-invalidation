# Tasks: Inspect stale objects

Each task names the check that proves it is done. The proposal is approved (G1) and ADR 0005 is accepted.

## 1. Rule and session

- [x] 1.1 Write the function that chooses the stale object (D2), and use its definition of a spread object in the sentences about the refill. Check: unit tests for nothing stale, one spread, several spread, several stale and none spread, and the same choice when the input lists come in another order; the existing tests of the sentences pass unchanged.
- [x] 1.2 Inspect the URLs of D1 after the refill. Check: a session test per scenario of "Inspection after the refill" and "Inspection of a stale object", with injected planners where the scenario names one and with a content change before the approval for "Another object changes while the plan waits", and a test of "Second inspection in the trace" with one and with two inspections.
- [x] 1.3 Update the steps of the eval of D7. Check: `pnpm test` passes, the metrics of that eval are the same, and no other existing assertion changed.
- [x] 1.4 Update the README and the line of `AGENTS.md` about the session, which mention only the page of the request. Check: both give the rule, and the README links ADR 0005.

## 2. Reports on the page

- [ ] 2.1 Show the report of the stale object, its reason and the number of the others (D3). Check: browser tests with product 103, 101 and 108 at 1280×800 and 390×844, including that the outcome needs no scrolling, and unit tests of the view for the runs that the page cannot reach.
- [ ] 2.2 Add the summary to the title of the collapsed report (D5). Check: a browser test with the exact title for product 108 and for product 114, and a unit test for a report where every copy matched.

## 3. Top of the page

- [ ] 3.1 Add the step of the inspector (D6). Check: a browser test of its text, its place, its border and that the other steps have none, at both sizes.
- [ ] 3.2 Move the definitions above the scenarios and update the assertion of D7 (D6). Check: a browser test per scenario of "Vocabulary is defined", with every term once in the page, and the first scenario visible without scrolling at both sizes.
- [ ] 3.3 Stop and show the author screenshots, on a phone and on a desktop, of the first view, of product 103 after approving and of product 108 after approving. Check: the author accepts them.

## 4. Close

- [ ] 4.1 Run `pnpm verify`. Check: it passes.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- The author merges (G2) and deploys (G3).
- The author decides on the edits of `plan-with-live-model` listed in D8, before that change starts.
