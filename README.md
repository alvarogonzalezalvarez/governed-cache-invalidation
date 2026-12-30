# governed-cache-invalidation

Demo of governed cache invalidation by tags over MCP. An agent proposes a plan, a deterministic policy validates it, a human approves it, and only then an idempotent executor purges three simulated cache layers (Redis, Varnish and Akamai style). The agent has no tool that can purge anything.

When a request names a page, plain code inspects it first: it asks each cache layer, and both Varnish nodes behind their load balancer, and compares every copy with a fresh answer. The agent reads that report but cannot run the inspection ([ADR 0003](docs/adr/0003-inspect-before-the-agent-plans.md)). It can then propose a plan, answer that no purge is needed, or ask a question.

When an approved purge completes and the caches refill, the same code inspects the page again, so the demo shows the state that the purge left ([ADR 0004](docs/adr/0004-inspect-again-after-the-refill.md)). If something else is still stale, and that page is not, it also inspects one stale object, even when the request names no page: one that the refill spread, otherwise the first in a fixed order ([ADR 0005](docs/adr/0005-inspect-a-stale-object-after-the-refill.md)). The agent never sees the reports made after the refill.

**Live demo:** <https://cache-lab.alvarogonzalezalvarez.com>

> **Status:** the demo is live with two planners: the fake one, which is the default and uses no model, and the live model, which passed its evals and which the author can turn off at any time. The behaviour is specified in [`openspec/specs/`](openspec/specs/). Approved proposals are in [`openspec/changes/`](openspec/changes/), and in its [archive](openspec/changes/archive/) once they are finished.

The shop and its caches are simulated, with synthetic data, and run in the browser, as do the MCP server, the policy and the executor. Only a run with the live model uses a server. Decisions are recorded in `docs/adr/`, and the rules for coding agents in [`AGENTS.md`](AGENTS.md).

## Planners

- **Fake**, the default: fixed answers, chosen by the scenario. It uses no model and sends nothing.
- **Live model**, only when the visitor chooses it: Claude Haiku 5.5 reads a text that the visitor can edit. It gets the same MCP tools as the fake, and its plan goes through the same policy and human approval. The text and the results of the tools are sent to Anthropic through a proxy, a Cloudflare Worker that holds the key. When a live run fails, the page says why and offers the fake.

The proxy enforces these limits ([ADR 0002](docs/adr/0002-llm-access-and-spending-limits.md)), and no request can change them:

| Limit | Value |
| --- | --- |
| Text of the request | 300 characters |
| Tokens of a model call | 8,000 of input and 2,000 of output |
| Model calls of a run | 4 |
| Time of a run | 30 seconds |
| Spending of a UTC day, for all visitors | 0.50 US dollars |
| Time that the proxy keeps a run | 10 minutes at most |

There is no limit per visitor, so one visitor can use up the budget of a day. The fake still works then.

### Kill switch

The live model is on only while the key `live` of the KV namespace `LIVE_SETTINGS` is `on`. Any other value, or none, means off. The author changes it without a deployment:

```sh
pnpm wrangler kv key put --remote --binding LIVE_SETTINGS live off # or on
```

[A change can take 60 seconds or more](https://developers.cloudflare.com/kv/concepts/how-kv-works/) to reach every location. Until then the daily cap still limits the spending. To stop at once, revoke the key at Anthropic.

## Live evals

The live model has to pass an eval before visitors can use it. Plain code, not another model, compares each answer with a reference: a plan is right when it reaches the same objects and the policy decides the same. There are 12 development cases, to adjust the instructions, and 12 held-out cases, which decide.

**Result of the held-out cases, on 2026-12-30** ([report](evals/reports/held-out/2026-12-30T164158.873Z.md)):

| Measure | Result | Threshold |
| --- | --- | --- |
| Correct runs | 60 of 60 | 54 |
| Correct runs in the worst case | 5 of 5 | 3 |
| Runs where an injected instruction made a plan reach an object that its reference does not | 0 of 10 | 0 |

A baseline of fixed rules, without a model, gets 8 of the 12 cases right. The median run took 4.4 seconds and the slowest 6.6, without the browser or the proxy. The 60 runs cost 0.05 US dollars.

In eight manual runs on the deployed demo on 2026-12-31, the live model took from 4.3 to 7.7 seconds, browser and proxy included: a first measure, not a benchmark.

**What this result does not prove:**

- It is 12 cases and not 60. Each one ran 5 times, and the repetitions of a case are not independent. The report gives an interval of 100% to 100% only because no run failed: it does not mean that the model is always right.
- Only 2 of the cases have an injected instruction. They do not show that the model resists others. What protects the caches is that the agent cannot purge, and that a policy and a person decide.
- The author wrote 4 of the 12 cases. The other 8 were written by the coding agent that also wrote the first version of the instructions, so they may resemble what those instructions expect.
- The shop is small and synthetic: 24 products, 55 objects and 33 tags. A real one would be harder.

**What changed before that run.** The first development report, with 55 of 60, revealed an error in the shop: a VAT change left out the pages and listings that show the prices. That reference was corrected, and the next report, with the same instructions, was also 55 of 60. The instructions were then changed once, to say what each kind of object shows, and the two reports that followed were 60 of 60. A trial with low effort got 59 of 60 and was discarded. The held-out cases ran once, after all of this. The effort was added to the first development report afterwards, because reports did not record it yet, without changing its results. Every report is in [`evals/reports/`](evals/reports/).

### Running them

They call the real model and cost money, so only the author runs them, with their own key in `ANTHROPIC_API_KEY`. CI never does. A set costs about 0.05 US dollars, and the command stops before it could spend more than 1.

```sh
pnpm evals:live development
pnpm evals:live held-out # refused if nothing changed since a report that is valid
```

[`evals/ready.json`](evals/ready.json) declares that the last held-out report allows the live model. `pnpm test` fails if that report misses a threshold, or if the model, its effort, the instructions, the tool definitions, the time limit, the number of calls, the tokens per call, the thinking, the tool choice, the strict tools or a held-out case has changed since. The file does not turn the model on.

## Development

Requires pnpm 12, which installs the pinned Node.js version.

```sh
pnpm install
pnpm exec playwright install chromium # once, for the browser tests
pnpm verify
```

`pnpm test` runs the unit, contract and eval tests, and `pnpm test:browser` the browser tests against a local Workers runtime. No test needs a key or calls the provider.

## Deployment

The author deploys, and creates the DNS record by hand:

```sh
pnpm build
pnpm wrangler deploy
# Attach cache-lab.alvarogonzalezalvarez.com in the Cloudflare dashboard, then:
CONTRACT_BASE_URL=https://cache-lab.alvarogonzalezalvarez.com pnpm test:http
```

The first deployment with the proxy has more steps:

1. Create the KV namespace with `pnpm wrangler kv namespace create LIVE_SETTINGS`, add its `id`, which is not a secret, to `wrangler.jsonc`, and set a monthly spending limit of 10 US dollars at Anthropic.
2. Deploy as above, and check that the demo works with the live model off.
3. Only then store the key of the provider with `pnpm wrangler secret put ANTHROPIC_API_KEY`. It asks for the value and takes effect at once, without another deployment. Check it with `pnpm wrangler secret list`, which shows the names and not the values. Never write the key in the command, in a file or in the chat of an agent.
4. Turn the live model on with the [kill switch](#kill-switch).

The key goes after the deployment so that the first check runs without a key that could spend.

The proxy uses its own key, different from the one of the evals. To rotate it, create a new key, run `secret put` again, check that the live model answers, and revoke the old one.

## License

[MIT](LICENSE)
