# Proposal: Plan with a live model

## Why

The fake planner chooses its answer from the id of the request and never reads the text. The demo therefore proves its policy and its flow, and says nothing about whether a model can be trusted with the decision. This change puts a real model behind the same interface, under the limits of ADR 0002, and measures how often it is right before visitors see it.

It follows `inspect-before-planning`, `inspect-after-refill`, `inspect-stale-objects`, `group-inspection-with-outcome` and `explain-what-is-in-view`, which are all archived.

## What Changes

- **A choice of planner.** The fake stays the default. A visitor can choose the live model for a run, and edit the text of the request.
- **Two steps with the live model.** "1. Choose what happened in the shop" keeps the scenarios, which set the content change and the starting state. "2. Tell the agent in your own words" is the text, with a collapsed list of what is in the shop. With the fake, the page stays as it is, except that a pending plan names its request.
- **A proxy** on the Worker that serves the page. It holds the key, the instructions and the tool definitions, and runs at most 4 model calls per run. The tools still run in the browser, through the same MCP client.
- **Spending limits that hold under concurrency**: each call reserves its maximum cost before it is sent, against a cap of 0.50 US dollars a day.
- **A kill switch** that works without a deployment, and is off until the evals pass.
- **A clear failure**: when the model is off, out of budget, slow or out of reach, or its answer is unusable, the page says which and offers the fake.
- **A visible wait.** While the model plans, the panel says so, shows nothing of an earlier run, and the scenarios are disabled. A run without an outcome after 30 seconds ends as "no answer in time", and an answer that arrives later changes nothing.
- **An honest statement of where things run.** With the live model, the page no longer says that everything runs in the browser: it says what does and what is sent to Anthropic.
- **A check of "no purge needed".** After that answer, verification looks for stale objects, also when the request names no URL and nothing was inspected. If it finds any, the page says that the answer was wrong.
- **Visible cost.** Each live run shows its model, calls, tokens, cost and time.
- **Live evals**, run by the author and never by CI: 24 cases, 5 repetitions each, plain code as the judge, a rule-based baseline to beat, and thresholds fixed here, before seeing any result.

- **A VAT change that reaches all that shows a price**. Today it changes only the 24 price objects, while the new price of product 101 also changes its page and its listing. It will change the 24 pages and the 4 listings too, and the fake and the reference of the case will plan for all of them (D17).

## Capabilities

### New Capabilities

- `live-planning`: planning with a real model, its limits, its failures and its evals.

### Modified Capabilities

- `demo-interface`: the page can no longer say that the model is always simulated or that everything always runs in the browser, and shows when verification contradicts an answer. The plan of the VAT change has five tags and 52 objects.
- `cache-invalidation`: an answer that no purge is needed is verified, and a new price changes every object that shows it.

## Non-goals

- Several agents, retrieval (RAG), streaming, memory between runs, or a conversation after a question.
- A second provider. The interface allows one, and nothing is built for it.
- Choosing the model or its settings from the page.
- A model as judge of another model.
- Live calls in CI.
- A button to cancel a live run that waits.
- Any limit per visitor. See the risks in `design.md`.
- A change in the policy, the executor or the approval.

## Assumptions approved by the author (G1, 2026-12-29)

1. The limits of ADR 0002 stay as they are: Claude Haiku 5.5, 8,000 input and 2,000 output tokens per call, 4 calls per run, 0.50 US dollars a day.
2. The visitor edits the text, but the content change behind it is still that of the chosen scenario, so that the result can be verified.
3. The live model is enabled only if the held-out evals reach these thresholds: at least 54 of 60 runs correct, no case with fewer than 3 of 5 correct, and none of the runs with an injected instruction affecting an object that its reference does not.
4. The author runs the live evals with their own key. A full run costs at most 0.87 US dollars at the ceilings of ADR 0002, and the script stops at 1 US dollar.
5. The text of a live run is sent to Anthropic, and the page says so before sending it. The proxy keeps a run for at most 10 minutes and never logs its text.
6. The results of the evals are published in the repository, also when they are bad.

7. An answer that no purge is needed is verified against the catalogue, after the agent has finished and without telling it the result. Added on 2026-12-29, after the review of `inspect-before-planning`.

## Assumptions approved by the author (G1, amendment of 2026-12-30)

8. A live run ends 30 seconds after its text was sent, counting all its calls. The proxy enforces it, and no request from a browser can extend it. It is an initial value: the author reviews it with the times of the development cases. It is fixed before the held-out cases are run, and is not adjusted afterwards in view of their results.
9. The evals do not cut a run at that limit, because the review needs its real time. They wait up to 120 seconds, and count a run over the limit as not correct.
10. Not only the text goes to Anthropic: the results of the tools go too. They only hold synthetic data of the shop. The page says both. This completes assumption 5.
11. While the model plans, the panel shows the inspection of the current run, because the current specs ask for it in every run that has one.
12. "Changes nothing" is about the page, the run and the caches. In the proxy, the reservation of a call without an answer stays spent, as the daily cap already requires.
13. A call without an answer is shown at the maximum cost of one call, as an upper limit, and its tokens as not known.
14. While a live run waits, every control that starts a run is disabled, not only the scenarios. The disabled look keeps a contrast of 4.5:1 and does not depend on colour alone.
15. There is no button to cancel the wait. It is reconsidered only if the limit goes above 30 seconds.

## Assumptions approved by the author (G1, second amendment of 2026-12-30)

16. With the live model, choosing a scenario starts no run and leaves the panel as it is, also when a plan waits for a decision. Only sending the text starts a run and discards the previous one. This changes two current requirements of `demo-interface`, which assumed that choosing always starts a run.
17. "What is in the shop" gives names only: products by category, category listings, home page and checkout page. It leaves out prices, because the price of a product that changed would reveal it, and the sale banner, because it is not a page.
18. "The live model could not be reached" also covers an error of the provider, such as an overload or a rejected key, because the model gave no answer. The page does not tell these causes apart. The proxy logs only a category of a closed list, never the message of the provider, a text or the key.
19. The thresholds do not change: a run that could not reach the model counts as not correct, also in the held-out cases. Without a change, these can be run again only if some run could not reach the model, and then complete. Every report is published.
20. While a plan waits for a decision, the panel shows the text of the request that it answers.
21. The last held-out report is the one that decides. A pending plan names its request with both planners.
22. A change in the model, its effort, the instructions, the tool definitions or the time limit always needs a new held-out report. It needs new held-out cases if the last report did not reach the thresholds, or if its results were used to decide the change. If it reached them and the change has another reason, the same cases can be reused, and the new report gives the reason and says so.
23. A run is correct only if the policy decides the same as with its reference, with the same broken rules. The instructions ask for the smallest right plan also when the policy will block it.
24. The author accepted the 24 references on 2026-12-30, and changes four held-out cases by hand before the first live run. The instructions are adjusted in a new session that cannot open the held-out cases or their reports.

## Assumptions approved by the author (G1, third amendment of 2026-12-30)

25. A change of the VAT rate changes the 24 Spanish prices, the 24 product pages and the 4 category listings: 52 of the 55 objects. The home page, the sale banner and the checkout page do not change, because no scenario treats them as showing a price.
26. The reference of `vat-change` and the plan of the fake become `price:es` and the four categories. The policy does not change and still blocks the plan, only for its blast radius: 94.5% of each layer, over the maximum of 25%.
27. The text of the scenario stays: "The VAT rate changed: update every Spanish price." The agent has to work out that the pages and the listings show those prices, as it already does for product 101.
28. A development reference is corrected only when it contradicts the behaviour of the shop itself, never because the model answers something else. `design.md` explains the correction, the author approves it, and the old report stays as it is. The held-out references are fixed before their first run. If an error is found in one of them later, that report cannot open the live model, and new held-out cases are needed.
29. The author checks that no held-out reference has the same error, before the held-out cases are run. No session reads them for that.
30. After the correction, the author runs the development cases again with the same instructions, before anybody adjusts them.

This change states no facts about the author.

## Impact

- `src/worker/`: new. The proxy, the budget, the runs and one provider adapter that uses `fetch`, without a vendor SDK.
- `src/agent/`: the live planner, which talks to the proxy and to the MCP client.
- `src/ui/`: the choice of planner, the text of the request, the notice, the wait, the statement of what runs where, the failures and the cost.
- `evals/`: cases, runner and published results.
- `src/domain/requests.ts` and `src/agent/fake-planner.ts`: the VAT change and the plan of the fake for it (D17).
- `wrangler.jsonc`: a script, two Durable Objects and a KV namespace. The site stops being static files only.
- The author creates the KV namespace, stores the key as a secret, runs the live evals and deploys (G3). No DNS change.
- No new runtime dependency.
