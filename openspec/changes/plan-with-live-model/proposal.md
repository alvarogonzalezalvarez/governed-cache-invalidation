# Proposal: Plan with a live model

## Why

The fake planner chooses its answer from the id of the request and never reads the text. The demo therefore proves its policy and its flow, and says nothing about whether a model can be trusted with the decision. This change puts a real model behind the same interface, under the limits of ADR 0002, and measures how often it is right before visitors see it.

It follows `inspect-before-planning`, `inspect-after-refill`, `inspect-stale-objects` and `group-inspection-with-outcome`, which are archived, and `explain-what-is-in-view`, which has to be archived before this change starts.

## What Changes

- **A choice of planner.** The fake stays the default. A visitor can choose the live model for a run, and edit the text of the request.
- **A proxy** on the Worker that serves the page. It holds the key, the instructions and the tool definitions, and runs at most 4 model calls per run. The tools still run in the browser, through the same MCP client.
- **Spending limits that hold under concurrency**: each call reserves its maximum cost before it is sent, against a cap of 0.50 US dollars a day.
- **A kill switch** that works without a deployment, and is off until the evals pass.
- **A clear failure**: when the model is off, out of budget, slow or unusable, the page says which and offers the fake.
- **A check of "no purge needed".** After that answer, verification looks for stale objects, also when the request names no URL and nothing was inspected. If it finds any, the page says that the answer was wrong.
- **Visible cost.** Each live run shows its model, calls, tokens, cost and time.
- **Live evals**, run by the author and never by CI: 24 cases, 5 repetitions each, plain code as the judge, a rule-based baseline to beat, and thresholds fixed here, before seeing any result.

## Capabilities

### New Capabilities

- `live-planning`: planning with a real model, its limits, its failures and its evals.

### Modified Capabilities

- `demo-interface`: the page can no longer say that the model is always simulated, and shows when verification contradicts an answer.
- `cache-invalidation`: an answer that no purge is needed is verified.

## Non-goals

- Several agents, retrieval (RAG), streaming, memory between runs, or a conversation after a question.
- A second provider. The interface allows one, and nothing is built for it.
- Choosing the model or its settings from the page.
- A model as judge of another model.
- Live calls in CI.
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

This change states no facts about the author.

## Impact

- `src/worker/`: new. The proxy, the budget, the runs and one provider adapter that uses `fetch`, without a vendor SDK.
- `src/agent/`: the live planner, which talks to the proxy and to the MCP client.
- `src/ui/`: the choice of planner, the text of the request, the notice, the failures and the cost.
- `evals/`: cases, runner and published results.
- `wrangler.jsonc`: a script, two Durable Objects and a KV namespace. The site stops being static files only.
- The author creates the KV namespace, stores the key as a secret, runs the live evals and deploys (G3). No DNS change.
- No new runtime dependency.
