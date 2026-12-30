# Tasks: Plan with a live model

Each task names the check that proves it is done. Tasks marked **Author** need the author's key or account: leave them unticked and continue.

## 1. Proxy with a scripted model

- [x] 1.1 Add the Worker, its two Durable Objects, the KV binding and the test configuration (D1, D5, D6). Check: `pnpm test:browser` passes with the page unchanged, `/api/*` answers with the headers of D6, and the production configuration has no scripted adapter.
- [x] 1.2 Budget (D3). Check: tests for 20 concurrent reservations with room for one, an unknown cost, a replaced reservation and a change of UTC day.
- [x] 1.3 Runs: 4 calls, results accepted once, deletion after 10 minutes. Check: a test per scenario of "Limits per run" and "Forgotten run", and for "Results after the limit", "Request that names a limit" and a call that is given only the time left (D12), with a simulated clock. The test of the limit tries it in the body, the query and the headers, when starting a run and when sending results.
- [x] 1.4 Closed requests, fixed list of reasons and kill switch (D4). Check: a test per scenario of "Closed proxy" and "Kill switch", and a test that finds no request text in the logs.

## 2. Live planner

- [x] 2.1 Write the planner that joins the proxy and the MCP client, with the three endings (D2). Check: session tests with scripted answers for each ending and each reason to fail, and a contract test that the tool definitions match the MCP server.
- [x] 2.2 Write the Anthropic adapter and the instructions. Read the current documentation of the provider first. The instructions ask the model to group independent queries in one call. Check: tests on recorded shapes for tool use, with one and with several tool calls in the same answer, refusal, output limit, schema failure and provider error; none calls the network.
- [x] 2.3 Import rules: `src/agent/` cannot import `src/worker/`, and nothing in the browser can import a provider adapter. Check: `pnpm check:lint` fails on a temporary import of each kind.
- [x] 2.4 Verify an answer that no purge is needed (D9). Check: session tests with a planner that gives that answer for `price-101` and for `check-120`, a contract test that no tool returns the verification, and a browser test, with the scripted adapter, of the answer shown as wrong.
- [x] 2.5 Test that the text of a planner only chooses which fixed definitions the panel shows (`explain-what-is-in-view`, D3). Check: a test with an injected planner whose text uses "node" and "refill" and has HTML tags, in a run where the fake leads to neither definition, such as `some-price`. The panel gives both definitions once each, with their fixed words, and shows the text of the planner literally, without creating any element from it.
- [x] 2.6 Time limit, run in planning and late answers in the session (D12). Check: session tests with a simulated clock and a planner that answers on demand, one per scenario of "Late answers change nothing" and for "No outcome in time" and "Several calls". A late tool call is rejected and does not reach the trace. The existing tests of the fake pass without a change in their assertions.
- [x] 2.7 Reason "the live model could not be reached" (D15), in the closed list, the proxy, the live planner and the session. Check: a test for each row of the table of D15, with the errors of the network, of the proxy and of the provider, when counting and when calling. The tests that expected "unusable answer" for one of those errors expect the new reason, and those of an answer of the model do not change. A test per category of "Category of a provider error" finds only the category in the logs, with a provider whose message holds the text and the key.

## 3. Interface

- [x] 3.1 Choice of planner (D10), text, notice, failures and cost, each in its place (D11). Check: a browser test per scenario that names the page, on a phone and on a desktop, with the scripted adapter. The test of "Text that asks for something else" also checks the inspection after the refill when the purge does not cure the page.
- [x] 3.2 The wait: heading, disabled controls with their text, focus, and one run at a time (D12). Check: a browser test per scenario of "Waiting for the live model", "One run at a time" and "No outcome in time", on a phone and on a desktop, with the scripted adapter holding its answer and a simulated clock. One test counts the requests that start a run, and one covers "Run that ended without waiting for a call".
- [x] 3.3 What runs in the browser and what is sent to Anthropic (D13), in the header and in the text of `index.html` for browsers without JavaScript. Check: a browser test per scenario of "What runs in the browser" and of "The page explains itself", which also looks for "Everything runs in your browser" in the whole page: present on opening, absent with the live model chosen, while it plans and after it ends.
- [x] 3.4 Two steps with the live model: titles, sentence next to the text, and "What is in the shop" (D14). Check: a browser test per scenario of "Two steps with the live model", "Choosing what happened" and "What is in the shop", of "Undecided plan and the live model", of "Focus after choosing what happened", of "Live model out of reach" and of "A pending plan names its request", on a phone and on a desktop. Unit tests that build the list from an altered catalogue, and that compare it for every scenario before, during and after its run. The tests of the first view and of the fake pass without a change, with the first scenario visible at 390×844. The list, closed and open, is among the states checked for contrast and for sideways scroll.
- [x] 3.5 Stop and show the author screenshots of the two steps with the list open, a live run that waits, a finished live run, the cap reached, an unusable answer and a model out of reach. Check: the author accepts them.

## 4. Evals

- [x] 4.1 Write the 24 cases with their references, the judge and the baseline (D7). Check: unit tests of the judge with one right and one wrong answer of each kind, and the baseline runs over the 24 cases.
- [x] 4.2 **Author:** review the 24 references. Check: the author accepts them before any live run.
- [x] 4.3 Runner with spending stop and report. It calls the adapter directly, measures each run up to 120 seconds and marks those over the time limit of the proxy (D12). Check: tests with the scripted adapter for the stop, a run that could not reach the model and one with an unusable answer, which the report shows apart, a slow run that keeps its real time and is not correct, and a second held-out report that does not replace the first. A test per scenario of "Repeating the held-out cases" and of "Held-out cases after a change" (D16), which finds no call to the model when the repetition is not allowed. The held-out reports go to `evals/reports/held-out/`, and every report warns next to the interval that the repetitions are not independent.
- [x] 4.8 Correct the VAT change (D17), before 4.4 goes on: the scenario, the plan of the fake, the reference and its reason, and the tests that D17 names. Check: a unit test that every scenario with a new price (`price-101`, `some-price` and `vat-change`) changes the page, the price and the listing of each product whose price changes, and nothing else. The test of the references also tries every plan with as many tags as the reference, and fails with the old reference of `vat-change`. The tests that D17 does not name pass without a change in their assertions, and the report of 2026-12-30 and `src/worker/instructions.ts` have no difference. If `tests/evals/held-out.test.ts` fails, stop and give its name, without opening the cases.
- [x] 4.9 **Author:** check that no held-out reference has the error of D17: a new price that does not change all that shows it. Check: the author confirms it before 4.6, and `tests/evals/held-out.test.ts` passes.
- [x] 4.4 **Author:** change four held-out cases by hand, and then run the development cases. A new session, which cannot open the held-out cases or their reports, adjusts the instructions with the development reports (`handoff.md`). After 4.8, and before that session starts, the author runs the development cases again with the same instructions. It counts and reports how many runs end in "too many steps". Check: `tests/evals/held-out.test.ts` passes before the first live run, and a report is committed for each run, with that count.
- [x] 4.5 **Author:** review the limit of 30 seconds with the times of the last development report: median, 95th percentile, maximum and runs over the limit. The implementer proposes to keep it or a new value, with a margin for the browser and the proxy. Check: `design.md` records the figures and the value that the author accepts, before 4.6. If it changes, the specs, the code and the tests use the new one. If it goes above 30 seconds, the author also reconsiders a button to cancel the wait, which is out of scope until then. The value is fixed from here on, and is not adjusted in view of the held-out results.
- [x] 4.6 **Author:** run the held-out cases with the final instructions, once, or again under the rules of D16. Check: every report is committed, whatever its result.
- [x] 4.7 Test that `evals/ready.json`, when it exists, matches the deployed model, effort, instructions, tool definitions and time limit, and the last held-out report, which passes and has the same version of every case as `evals/held-out.ts` (D8, D16). Check: the test fails when one character of the instructions changes, when the effort changes, when the time limit changes, and when a held-out reference changes.

## 5. Close

- [x] 5.1 Update the README (planners, limits, kill switch and its delay, how to run the evals, latest result) and `AGENTS.md` (structure, commands, and the wording about v1 and about running entirely in the browser). Check: every path and command that they name exists.
- [x] 5.2 Run `pnpm verify`. Check: it passes without a key and without calls to the provider.

## 6. Points of the review

The review of the branch found these eight points, none blocking. None of them changes what the model receives in a normal run: the model, its effort, the instructions, the tool definitions and the cases keep the versions of the held-out report.

- [x] 6.1 Limit the size and the shape of what the proxy takes from the browser and gives to it (D18). Check: tests at each limit and over it, a test that the real results of every tool fit for every scenario and case, and a test that every question and reason of the reports fits.
- [x] 6.2 Look for room in the budget before the tokens are counted (D3). Check: with the cap reached, the provider receives nothing, neither to count nor to answer, and 20 calls at once still send one.
- [x] 6.3 "Run it with the simulated model" also marks the scenario that it runs. Check: a browser test that chooses another scenario before using it.
- [x] 6.4 Keep the edited text when the visitor changes planner and comes back (D14). Check: a browser test, which also finds the text replaced when another scenario is chosen.
- [x] 6.5 Stop reading a body as soon as it passes the limit. Check: a test with a body that never ends, which counts what is read of it.
- [x] 6.6 Say "at most" for a call that may not exist, because the proxy could not be reached (D15). Check: tests of the first call and of a later one, and a browser test of the text.
- [x] 6.7 Pin thinking, tool choice and strict tools in `evals/ready.json` (D8). Check: a test per value that fails when it changes, and the request to the provider is the same byte by byte.
- [x] 6.8 Say in the README and in D7 that the effort was added to the first development report afterwards. Check: the difference of that commit has nothing else in the report.
- [ ] 6.9 Limit the arguments of each tool call (D18), after the second review. Check: tests at the limit and over it, a test that every plan of the reports fits, and a test that the plan of 25 tags of the first development report reaches the policy. The request to the provider is the same byte by byte.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- The author merges (G2) and deploys with the switch off (G3), following the migration plan.
- The author decides whether to turn the live model on.
