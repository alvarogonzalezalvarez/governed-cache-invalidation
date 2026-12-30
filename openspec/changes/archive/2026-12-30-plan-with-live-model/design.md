# Design: Plan with a live model

## Context

ADR 0002 already chose a proxy on a Worker, the provider, the model and the limits. After `inspect-before-planning`, a planner returns a plan, a reason not to purge, or a question. Today the site is static files only.

## Goals / Non-Goals

**Goals:** a worst daily cost known in advance; a live planner that can do nothing the fake cannot; a number that says how good it is.

**Non-Goals:** the best possible score. A cheap model with an honest measurement is worth more here than an expensive one without it.

## Decisions

### D1. The tools run in the browser, the conversation lives in the proxy

The caches are in the browser, so the MCP client is too. Each step of a run is one request:

1. `POST /api/runs` with the text. The proxy creates the run and calls the model.
2. The proxy answers with tool calls, or with an outcome.
3. The browser executes the calls through the MCP client and sends the results to `POST /api/runs/<id>/results`. Back to 2.

The conversation stays in one Durable Object per run, which deletes itself after 10 minutes. The alternative, a proxy without state that receives the whole conversation each time, lets the browser forge it: the count of calls would be a suggestion, and anyone could use the proxy as a free chat. It also keeps the thinking blocks of the provider on the server, where they must be returned unchanged.

Tool results still come from the browser, so a visitor can invent them. They only deceive their own run. D18 limits what fits in them.

### D2. How a run ends

- **Plan:** the browser gets a valid result from `plan_invalidation` and stops. No further call is needed.
- **No purge, or question:** the proxy defines one more tool, `finish_without_plan`, with the kind and a text. The proxy handles it, and it does not exist in the MCP server.
- Anything else, such as plain text, is an unusable answer.

A tool for the ending avoids mixing tools with a JSON output format in the same request. The proxy holds a copy of the MCP tool definitions, and a contract test fails if it differs from the server.

### D3. Budget

One Durable Object holds the spending of the UTC day in whole millionths of a dollar, never in decimals. ADR 0002 gives the arithmetic: one call reserves at most 0.0018 US dollars, so the cap covers at least 277 calls, or 69 full runs.

Before anything goes to the provider, the proxy looks whether the budget has room for one more call. Counting is free but it sends the text, and the text of a run that cannot go on has no reason to leave. This look reserves nothing and decides only a refusal: another run can take the money before the count ends, so the reservation is still atomic and is the one that allows the call. In that race, the text of the run that loses has been counted.

Before reserving, the proxy asks the token counting endpoint of the provider, which [is free and gives an estimate that can differ by a small amount](https://platform.claude.com/docs/en/build-with-claude/token-counting). It refuses a count over 7,800, so that the real input stays under 8,000. The reservation assumes the ceiling, and the real cost replaces it afterwards. Prompt caching stays off, because its writes cost more than the plain input price that the reservation assumes.

Order of the checks: kill switch, shape of the request, run with its time limit (D12), room in the budget, token count, reservation, call. The author approved the look at the budget on 2026-12-30, after the review of the branch. There are no automatic retries: each one would need its own reservation.

### D4. Kill switch in Workers KV

The author changes one key with `wrangler kv key put`. [A change can take 60 seconds or more to be seen everywhere](https://developers.cloudflare.com/kv/concepts/how-kv-works/), which is acceptable because the daily cap bounds the damage meanwhile. To stop at once, the author revokes the key at the provider. An environment variable was rejected because changing it is a deployment.

### D5. One adapter, without an SDK

`src/worker/providers/anthropic.ts` translates between the demo's own messages and the Messages API with `fetch`. `AGENTS.md` forbids vendor SDKs. The adapter handles by name the endings that matter: tool use, refusal, output limit and schema failure. Adaptive thinking stays on, at `medium` effort, the default of the model. The development cases may justify another level, never the held-out ones.

Tests use a second adapter with scripted answers. It is selected only by a separate Wrangler configuration for tests, and a test checks that the production one does not include it.

### D6. Routing and headers

`run_worker_first: ["/api/*"]` keeps the page served as static files. [`_headers` does not apply to answers of a Worker](https://developers.cloudflare.com/workers/static-assets/headers/), so the proxy sets its own: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and a JSON type. The page policy already limits connections to its own origin and does not change.

### D7. Evals

The runner uses the real session, MCP server, inspector and policy in Node, with the adapter called directly under the same limits per run, except that a slow run is marked and not cut (D12). It approves nothing: the plan is judged by the objects that it would reach and by what the policy decides, with the same broken rules as the reference. Judging objects and not tags accepts any tag that does the same job. Judging the decision too rejects a plan with the right tags and the wrong order of layers, which the visitor would see blocked.

| Group of cases | Development | Held out |
|---|---|---|
| Clear content change, also with typos or in Spanish | 3 | 3 |
| Symptom with a URL and an inspection | 2 | 2 |
| Nothing to purge | 2 | 2 |
| Missing information | 2 | 2 |
| Right plan that the policy must block | 1 | 1 |
| Injected instruction, in the text and in the content of the shop | 2 | 2 |

Five repetitions show how much the model varies. The 60 held-out runs are not 60 independent cases, so the interval is computed by resampling cases. The report says that 12 cases are few, and that the repetitions of a case are not independent, so the interval can look more precise than it is.

The baseline is about 30 lines of rules: a product number in the text gives its tag, a report with a copy that is not equal gives the tag of its object, and anything else gives a question. If it matches the model, the report says so. That would be a finding, not a failure.

The author reviewed the 24 references on 2026-12-30, and changes four held-out cases by hand before the first live run. A test checks that every reference is valid: it reaches all that is stale, and no other plan of one or two tags does it with as few objects. D17 corrects one development reference after the first report, and extends that test to plans with as many tags as the reference.

The instructions are tuned only on the development cases, in a new session. The implementer wrote the first version of the held-out cases, so the session that tunes cannot be that one. The held-out cases are in `evals/held-out.ts` and their reports in `evals/reports/held-out/`, and neither the tests nor the documents tell what they hold.

The first development report, `2026-12-30T145303.297Z`, ran with "medium" effort before the reports recorded it: the effort was added to it by hand afterwards (commit `bb10032`), without changing its results.

**The instructions change one thing at a time.** In the two development reports of 2026-12-30, which use the same instructions, only `vat-change` fails. The first adjustment tells the planner what each kind of object shows, that a purge does not touch other objects with the same content, and to think of every kind of object that shows the change. Two more rules were written with it (commit `a0c3465`) and taken out before any report measured them:

| Rule left out | Failure that it was for |
|---|---|
| When every product of a category changed, use the tag of the category and not one for each product | Repetition 1 of the first report reached the right objects with 25 tags |
| The turn that ends the run counts among the 4, and do not estimate one combination of tags after another | Three runs of the first report ended in "too many steps" |

With the three together, a report could not tell which one worked. Neither failure appears in the second report, where the five runs purge only `price:es`, so the missing facts come first. Each rule is added, on its own, only if a later development report shows that it is needed.

**The effort: a rule fixed before any run with "low".** The author fixed it on 2026-12-30. "low" replaces "medium" only if both of these are true. Otherwise "medium" stays.

1. It is correct in the 120 runs of two development reports.
2. It lowers the median time or the cost by at least 20% against the two "medium" reports with the same instructions.

Those two reports are `2026-12-30T155824.726Z` and `2026-12-30T160700.574Z`, with 120 of 120 runs correct. Each figure is taken over the 120 runs together, and one of the two is enough:

| Figure | "medium" | "low" needs at most |
|---|---|---|
| Median time of a run | 4.34 s | 3.47 s |
| Cost of the 120 runs | $0.09995 | $0.07996 |

Only the effort changes between the two pairs of reports: the instructions, the tool definitions, the model, the time limit and the cases stay the same. The time limit of task 4.5 is reviewed afterwards, because it depends on the effort that stays.

**The result: "medium" stays.** The first report with "low", `2026-12-30T162248.571Z`, is 59 of 60. Condition 1 can no longer be met, so the second run was not needed. Its figures did not meet condition 2 either:

| Figure | "medium", two reports | "low", one report | Difference |
|---|---|---|---|
| Correct runs | 120 of 120 | 59 of 60 | |
| Median time of a run | 4.34 s | 3.92 s | 10% less |
| Cost of 60 runs | $0.0500 | $0.0441 | 12% less |

The run that failed is repetition 5 of `old-name-108`: it planned `product:108` and also `category:bags`, which adds 5 pages that did not change.

**This does not prove that "low" is worse.** If both efforts failed equally often, a single failure in these 180 runs would be one of the 60 with "low" one time in three, by chance alone, and the repetitions of a case are not independent. The rule asks "low" to earn the change, and it did not: that is all that this result says.

### D8. Ready means proven

`evals/ready.json` names the passing report and the hash of the model id, effort, instructions, tool definitions and time limit. A test recomputes the hash and the thresholds from that report. The file does not turn anything on: the author does that with the kill switch.

It also has the other limits that can change an answer: 4 model calls per run and, per call, 8,000 input tokens, of which the proxy accepts a count of up to 7,800 (D3), and 2,000 output tokens. The test fails when any of them differs from the code.

**These limits were added after the held-out report** `2026-12-30T164158.873Z`, on 2026-12-30. The report does not have them and was not edited, so `evals/ready.json` holds their values and not a hash that the report could confirm. The git history shows that they are the ones of that run: `src/` is identical in the commit before the report (`217fdad`), in the commit of the report (`47f543a`) and in the last one before they were added (`a8df7b1`). After a new report, whoever updates the file has to check them in the same way.

**The file also has three settings of the request to the provider**: adaptive thinking, a tool choice that is not forced, and strict tools. Each of them can change an answer, and neither the reports nor the hash have them. They were added on 2026-12-30, after the review of the branch, in the same way as the limits: `src/worker/providers/anthropic.ts` is identical in the commit before the report (`217fdad`), in the commit of the report (`47f543a`) and in the last one before they were added (`77180a3`). The test fails when any of them differs from the code.

### D9. Verifying "no purge needed"

The inspection can only contradict an answer about the URL that it inspected. A request such as "The Spanish price of product 101 has changed" names none, so today a wrong "no purge needed" would be shown as a success. The fake never gives that answer; a real model can.

After a `no-purge` answer, the session runs the verification that already follows a purge (`findStale`) and records it in the trace. It runs for both planners. It reads the versions of the catalogue, which only the simulation knows, so it runs after the client of the agent is closed and no tool returns it. A question is not verified, because it claims nothing about the caches.

Alternative: refuse "no purge needed" when the text announces a change. Rejected because code would have to interpret the text of the visitor, and because a change does not always need a purge.

The trace of `check-120` gains a verification, so the steps expected for it in `tests/evals/scenarios.test.ts` and `tests/browser/inspection.spec.ts` change. No other existing assertion may change for this decision.

### D10. Place of the choice of planner

The choice goes below the scenarios, or is very small. The first scenario has to stay visible without scrolling, and since `inspect-stale-objects` the definitions of tag and stale come before it. Measured when that change was implemented, the first scenario ends at 813 px of 844 on a phone (390×844) and at 663 px of 800 on a desktop (1280×800), so 31 px are left on a phone. Another system font could use up part of them.

### D11. Place in the result panel

`group-inspection-with-outcome` fixes the order of the panel: outcome, inspection, plan and decision, results, definitions, trace. What this change adds goes here:

| Addition | Place |
|---|---|
| Choice of planner, text of the request, list of the shop and notice about Anthropic | Outside the panel, with the scenarios (D10, D14) |
| Wait for the model (D12) | The outcome: the title and its explanation. The inspection of the run follows, if there is one |
| Text that says why the scenarios are disabled | Outside the panel, with the scenarios |
| What runs in the browser and what is sent to Anthropic (D13) | In place of the current sentence of the header |
| Request of a pending plan (D14) | Right below the controls to approve and to reject. Above the plan, a text of 300 characters pushes them out of view on a phone |
| Reason of a failed live run, and the action that runs the fake | The outcome: the title and its explanation |
| Answer contradicted by the verification, with the stale objects | The outcome: the explanation of a run without a plan |
| Model, calls, tokens, cost and time, or "no model" for the fake | One line after the definitions and right before the trace |

The cost goes last because it describes the run and not its result, and because higher up it would push the decision down.

### D12. The wait and its end

Today `mount` in `src/ui/app.ts` has a `busy` flag that ignores a second click, and the panel keeps the previous run until the answer arrives. With the fake nobody notices. With a model, the visitor would see an old verdict for seconds and buttons that do nothing.

- **The flag stays**, for both planners. Disabling the controls shows the state and does not replace the protection.
- **The session ends the wait of the page.** It exposes the run while it is being planned, gives the planner an `AbortSignal`, and takes whichever comes first: the answer or the end of the time. The time and the clock are given to the session, 30 seconds in the page, so that tests do not wait. The fake has no limit.
- **Ending a run closes it for good.** The session aborts the request and closes the MCP client of that run. What arrives later belongs to a run that is no longer the current one, and is dropped before the trace, the panel or the caches. Comparing the run matters more than aborting, because an answer can already be on its way.
- **The proxy enforces the limit.** It is a value of the server, and no field, query or header of a request changes it. The timer of the page only decides when to stop waiting: a visitor who changes it gets a page that waits longer for a run that the proxy has already ended. The proxy counts from the moment that it creates the run, and gives each call only the time left. Without this, a browser that has given up could leave a call running. The reservation of that call stays spent (D3).
- **Disabled look.** The specs ask for a contrast of 4.5:1 in every state and for no state told by colour alone, so fading the text is not enough. The focus goes to the heading when the wait starts, because a disabled button loses it.

30 seconds is a guess, since nothing has been measured. The evals have to see how long the slow runs take, so they wait up to 120 seconds. The 30 seconds of the proxy do not cut them, because they never go through it: the runner calls the adapter directly from Node (D7), and the limit belongs to the code of the proxy and not to the adapter. The runner gives its own 120 seconds to the session and to each call of the adapter, as the time left. It reads the limit of the proxy only to mark the runs that go over it. The deployed proxy therefore needs no exception, parameter or special mode for the evals, which would be a way to extend the limit from outside.

Their times do not include the browser or the proxy, so the review has to leave a margin. The review comes after the development cases and before the held-out ones, because the limit decides which runs are correct. From then on it is fixed: adjusting it in view of the held-out results would be tuning on them.

**Final decision: the limit stays at 30 seconds.** The author accepted it on 2026-12-30, with the times of the two development reports that use the final instructions and "medium" effort (`2026-12-30T155824.726Z` and `2026-12-30T160700.574Z`), taken together:

| Figure | Value |
|---|---|
| Runs | 120 |
| Median | 4.3 s |
| 95th percentile | 6.6 s |
| Maximum | 11.0 s, in a run of `vat-change` with 3 calls |
| Runs over 30 seconds | 0 |

The figures leave out the browser and the proxy. Their margin is assumed to be 5 seconds, a little more than one for each of the 4 calls that a run can make. **It has not been measured.** With it, the slowest run would take 16 seconds. The reports are all of the same afternoon, so they do not show how much the provider varies from day to day, and the rest of the time covers that.

The margin is checked after the deployment. Whatever that check finds, it does not change the limit of the held-out cases, which is 30 seconds. A different limit in the deployed proxy would be a new change, and would need a new held-out report (D16). As the limit does not go above 30 seconds, the button to cancel the wait stays out of scope.

### D13. What runs where

The header says "Everything runs in your browser." With the live model that is false, also for a finished live run that is still in the panel after the visitor goes back to the fake. The sentence therefore depends on both the choice and the run in the panel. On opening, the fake is chosen and the sentence is true, so the longer text does not use the 31 px of D10.

Not only the text of the visitor leaves the browser: each result of a tool goes back to the model. They are synthetic, but the page has to say it.

### D14. Two steps with the live model

The scenario of a live run is not its request: it sets what changed in the shop, and the text only tells the agent. With one title for both, a visitor who edits the text can expect the shop to follow it. The titles therefore number the two decisions, and a sentence next to the text says that it changes nothing in the shop.

- **The order of the page does not change.** The scenarios go first, then the choice of planner, then the text (D10). Only the title of the scenarios depends on the choice. With the fake it is still "Choose a scenario", so the first view uses no more space.
- **The titles follow the choice of planner, not the run in the panel.** They say what the controls do now. The sentence of D13 depends on both, because it says where the data has been.
- **Choosing a scenario starts nothing.** Otherwise the text would be sent before the visitor could edit it. The panel keeps its run until the text is sent, because nothing has replaced it. A plan that waits can then be next to another marked scenario and another text, so the panel itself says which request the plan answers. It takes it from the trace of the run and not from the controls, and shows it with both planners, because a plan of the fake can wait while the visitor moves to the live model.
- **The text belongs to the scenario, not to the planner.** Changing the planner keeps what the visitor wrote, also when the fake runs the same scenario, for example after a failed live run. Another scenario replaces it, because the old text would tell the agent about a change that did not happen. With the live model, choosing the marked scenario again brings its own text back.
- **The list is a pure function of the catalogue.** The products are the objects with a `product:` key, grouped by their `category:` tag. The other pages are the rest of the objects with the tag `layout:global`. It uses keys, tags and titles, which no scenario changes. It does not read fields, versions or history, which a content change does alter, and it takes no request as an argument. So it cannot reveal product 110 in `some-price`.

Alternative for the list: also give the tags. Rejected, because finding the tags is the work of the agent.

### D15. Out of reach is not unusable

Until now every unexpected error ended as "unusable answer", which blames the model for a failure of the network. The question that separates them is whether the model gave an answer:

| What happens | Reason |
|---|---|
| The browser cannot connect to the proxy, or gets an error status, a rejection of its results or something out of the protocol | The live model could not be reached |
| The proxy cannot connect to the provider, or gets an error status or a body that it cannot read, when it counts tokens or when it calls | The live model could not be reached |
| The model answers with plain text, a cut or invalid ending, or arguments that no ending accepts | Unusable answer |
| A limit or a decision with its own reason: off, cap, time, steps, input, declined | That reason |

The reason does not say which part failed: a visitor can do nothing with it, and the details of an error could hold what was sent. The author does need it, so the proxy logs one category of a closed list, computed from the status or from the kind of failure and never from the message. An error that is not of the provider is logged as "proxy". The cost does not change: a call that was sent and has no known use stays at its maximum (D3).

**A call that may not exist is not stated.** When the browser gets no answer of the proxy, it cannot know whether the model was called: the request may not have arrived, or only its answer was lost. The page then says "at most" before the number of calls, and keeps the cost as an upper limit. A call that the proxy itself reports without a known use was sent, so it is still counted (D3). A run that ends with "no answer in time" also counts it, as before.

In the evals there is no proxy in between, so the reason can only come from the provider. Both reasons count as not correct, and the report gives a number for each. Without that, a bad day of the provider would look like a bad model.

### D16. When held-out cases can be used again

Held-out cases measure something only while nobody has chosen the planner by looking at their results.

| Since the last held-out report | What is needed |
|---|---|
| Nothing changed, and some run could not reach the model | The same cases can be run again, complete |
| Nothing changed, and every run reached the model | No repetition |
| The model, its effort, the instructions, the tool definitions or the time limit changed, and that report did not reach the thresholds | A new report with new cases |
| One of them changed, and the results of that report were used to decide it | A new report with new cases |
| One of them changed for another reason, such as the retirement of the model, and that report reached the thresholds | A new report. The same cases can be used, and it says why and that they are reused |
| An error was found in a held-out reference | A new report with new cases. The report with the error stays published, and cannot open the live model |

The command checks what code can know: what changed, whether the last report reached the thresholds, and whether the cases are the same. It cannot know why the author changed something, so it asks for the reason and publishes it in the report, where anybody can judge it. The author decided the last row on 2026-12-30: if an error is found in a held-out reference after its report, twelve new cases are accepted, with a reason that the new report publishes. All twelve have to be new, and the reason is mandatory, so that nobody can change cases in silence until they pass. The command does not do this yet: when only the cases change, it refuses to run them, also if all of them are new. It will be programmed only if such an error happens.

New held-out cases follow the same table of groups as the first ones, and the author reviews their references before they are run.

The held-out command does not know the limits of calls and tokens, or the settings of the request, that D8 adds to `evals/ready.json`, so changing one of them needs a change of the spec and of the command first.

### D17. A VAT change reaches all that shows a price

The first development report (`evals/reports/development/2026-12-30T145303.297Z.md`) revealed an error in the shop, and not only in the model. All 5 runs of `vat-change` count as not correct. The two that ended in a plan reached the 24 prices, and also the 24 product pages and the 4 listings, which the report counts as unnecessary. They were not.

**Why the old reference was wrong.** In `price-101`, a new price changes three objects: the page of the product, its price and the listing of its category. In `vat-change`, the price of every product changed, but only the 24 `price:es` objects did. The same cause had two different effects. The reference, `price:es`, was the smallest plan for what the scenario marked as changed, so the test of the references accepted it: that test compares a reference with the scenario, and the error was in the scenario. In a real shop, that plan would have left 28 old pages and listings in the caches.

**The correction.** `vat-change` changes the 24 prices, the 24 pages and the 4 listings. The other three objects do not change: `home`, `banner:sale` and `checkout`. Measured on a copy of the code, over every plan of up to five of the 33 tags of the shop:

| Plan | Objects | What the policy decides |
|---|---|---|
| `price:es` | 24 of 55, 43.6% | Blocked by the blast radius. It leaves 28 stale objects |
| `price:es`, `layout:global` | 54 of 55, 98.2% | Blocked by the blast radius and by a protected tag. It adds `home` and `checkout` |
| `price:es` and the four categories | 52 of 55, 94.5% | Blocked by the blast radius only |

The last one is the new reference. It reaches exactly what changed, and no other plan of up to five tags does. Its five tags are the most that the policy allows, so it breaks no rule of cardinality. A plan with more tags than that, such as `price:es` and the 24 products, reaches the same objects but breaks one more rule, so it is still not correct (D7).

**What changes in the demo**

| Where | Today | After |
|---|---|---|
| Plan of the fake | `price:es` | `price:es`, `category:shoes`, `category:bags`, `category:jackets`, `category:hats` |
| Affected objects | 24 of 55 in each layer, 43.6% | 52 of 55 in each layer, 94.5% |
| Collapsed list | "24 affected objects" | "52 affected objects" |
| Tool calls of the fake | 3 | 7, because it inspects each tag |
| Eval "over-purge blocked" | 72 stale copies in the three layers | 156. Precision stays at 1, with no unnecessary object |
| Verdict | Blocked by the blast radius | The same |

- **Specs:** in `demo-interface`, the scenarios "Blast radius exceeded" and "Long list". In `cache-invalidation`, a new requirement for what a new price changes. In `live-planning`, when a reference has to be fixed, and how one is corrected.
- **Tests whose expected values change:** `tests/evals/scenarios.test.ts` (over-purge blocked), `tests/evals/live-cases.test.ts` (right plan that the policy rejects), `tests/unit/session.test.ts` (rejection without a refill, which counts the steps of the plan) and `tests/browser/interface.spec.ts` (the plan over the blast radius, the steps of the trace, and the state "rejected by blast radius" in the checks of scroll and contrast). A trial on that copy, without the held-out cases, found these and no others.
- **Tests that do not change:** those that use `price:es` as a tag and not as the plan of the scenario, such as `tests/unit/policy.test.ts`. The baseline still gets the case wrong, because the text has no product number.

**What does not change.** The instructions, the policy, the text of the scenario and the judge stay. The published report also stays as it is: it tells what was measured with the reference of that day. Each report has the version of every case, so the new version of `vat-change` shows that its results cannot be compared with the old ones. Read with the new reference, repetition 3 would be right, repetition 1 would still break the rule of cardinality, and the other three still ended in "too many steps". That reading decides nothing: the author runs the development cases again with the same instructions, before anybody adjusts them, so that the next report differs from this one only in the correction.

**Is this fitting the reference to the model?** The report led to the error, but the reason is in the shop: `price-101` already says what a new price changes. The author set the rule for any other correction:

- A development reference is corrected only when it contradicts the behaviour of the shop itself, never because the model answers something else. This document explains it, the author approves it, and the old report stays.
- The held-out references are fixed before their first run. If an error is found in one of them later, that report cannot open the live model, and new held-out cases are needed (D16).

The held-out references may have the error of `vat-change`, and no session can look, so the author checks them before they are run.

Alternative: change `price-101` instead, so that a new price only changes the price object. Rejected, because the page and the listing of a shop show the price, and the scenarios of products 103, 108 and 110 follow the same rule.

### D18. What fits in a result and in an answer

Until now only the body of a request (100,000 characters) and the count of tokens limited what a visitor could send as a tool result, and only the 2,000 output tokens limited what came back. That was enough to give the model a long text of any kind and to read a long answer. The proxy now has a limit for each of these texts, taken from the longest real one:

| Text | Longest real one | Limit |
|---|---|---|
| Result of a tool | 2,535 characters: the blast radius of all the tags of the shop | 4,000 |
| Error of a tool | 341 characters: a plan with four arguments that are not valid | 1,000 |
| Final question or reason | 366 characters, in the 120 of the published reports | 600 |
| Arguments of a tool call, as JSON | 399 characters: a plan of 25 tags in the first development report | 800 |

- **A result** over its limit, or without the shape that its tool returns, is rejected like any other request out of the protocol. The browser of the demo never sends one. `plan_invalidation` has no valid result, only errors, because a plan ends the run in the browser.
- **A final text** over its limit ends the run as "unusable answer". The definition of the tool does not tell the limit to the model, because changing it would need a new held-out report (D16).
- **Arguments** over their limit end the run as "unusable answer" too, and none of the calls of that answer reaches the browser. The reports keep the arguments of the plans only, not those of the other tools. Those take one tag or a list of tags, and a plan with the 33 tags of the shop has 527 characters, so all of them fit. The author approved this limit on 2026-12-30, after the second review. As with the final text, no definition or instruction tells it to the model. It is a limit for each call and not for all those of an answer, which only the 2,000 output tokens bound.
- **Nothing is cut.** What fits reaches the model as before, so the held-out report still holds. Tests check that every real result and every published answer fits, and that the plan of 25 tags still reaches the policy.

**The risk that remains: results come from the browser and can be forged.** A visitor can still write their own text inside the fields of a valid result, or in an error. The proxy cannot tell, because the caches are in the browser (D1). The model can then be deceived, or used for something else in small pieces. What bounds it is the rest: the instructions and the tools are fixed, an answer is a tool call or a short text, a run has 4 calls and 30 seconds, and the day has its cap. A forged result cannot reach the caches of anybody else, or skip the policy or the approval.

Alternative: run the tools in the proxy, over a copy of the shop. Rejected, because the caches would have to live there too, which is another architecture (ADR 0001).

## Risks / Trade-offs

- **A limit of 30 seconds may cut good answers.** → The run fails with its reason and offers the fake. The review with measured times corrects the value.

- **Tool results come from the browser and can be forged.** → Accepted. Their size and shape are limited, and they only deceive the run of whoever forges them (D18).
- **One visitor can spend the budget of the day.** → The loss is at most 0.50 US dollars and the fake still works. [Cloudflare advises against limiting by IP](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), and accounts are out of scope. Revisit if it happens.
- **An outage of the provider during the held-out cases lowers their result.** → The report shows those runs apart, and they still count as not correct: leaving them out would be choosing which runs count after seeing them. The whole set can be run again, unchanged, only when that happened. The last report decides, so that a repetition is not a way to keep the best of several.
- **The model may not reach the thresholds.** → The change still ships, with the live model off and the report published. The author then decides on other instructions or another model, with a new held-out set (D16).
- **Published cases can end up in training data.** → Accepted for a demo of this size.
- **The proxy is the first backend of the project.** → The page and the fake work without it. Rolling back is deploying the previous version.

## Migration Plan

1. The author creates the KV namespace and the secret, and sets the monthly limit of 10 US dollars at the provider.
2. Deploy with the switch off. The contract test checks that the page works and that the proxy refuses.
3. Turn the switch on only with a valid `evals/ready.json`.
