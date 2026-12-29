# Proposal: Inspect before planning

## Why

Today a run starts from a content change that the demo already knows. In practice it starts from a symptom: a page shows old content, and nobody knows which copy is wrong. Before choosing a tag, someone has to find out what each cache holds. This change adds that diagnosis, and gives the planner two honest answers that it lacks today: "nothing to purge" and "I need to know more".

It is the first of two changes. The second, `plan-with-live-model`, puts a real model where the fake is, and needs these facts to be judged against.

## What Changes

- **An inspector.** Given a URL of the simulated shop, plain code requests it through each layer and reports, for each copy: whether it was cached, its age and time to live, its tags, and how it compares with a fresh answer.
- **Two Varnish nodes behind a load balancer.** Only the balancer can be reached. The inspector tells the nodes apart by the id of the stored object, and says so when it has seen only one.
- **The inspector declares its own footprint.** A request that misses stores a copy. The report names the copies that this inspection, or an earlier one, created.
- **The agent reads the report and cannot run the inspector**: a fourth read tool, `read_inspection` (ADR 0003).
- **Two more outcomes besides a plan**: no purge needed, and a question to the visitor. Neither can purge anything. If the agent says that nothing needs purging and the report shows a different copy, the page shows the contradiction.
- **Four new requests**: an old copy in one node, a copy that lacks a new field, copies that an earlier inspection created, and a request that does not say which product changed.
- The model is still the fake. The five current requests and their results do not change.

## Capabilities

### New Capabilities

- `cache-inspection`: what the inspector requests, what it reports, and what it admits not knowing.

### Modified Capabilities

- `cache-invalidation`: one more read tool, two Varnish nodes, outcomes without a plan, and evals for the four new requests.
- `demo-interface`: the report on the page, runs that end without a plan, and scenarios with a prepared starting state.

## Non-goals

- A live model: it is the next change.
- Real Akamai, Varnish or Redis, in the page or in containers. The nodes, the balancer and the headers are simulated.
- More than one site or data centre.
- Expiry: time does not pass during a run.
- URLs outside the simulated shop.
- Asking for an inspection from the agent, or a conversation after its question.
- Any system, name, tag, URL or configuration of a real company.

## Assumptions that need the approval of the author (G1)

1. The two nodes are simulated in the browser, as the rest of the demo. A laboratory with real containers would need its own change and an ADR.
2. The inspection runs before the agent and is not one of its tools (ADR 0003, proposed).
3. One site with two nodes is enough to show the problem.
4. An inspection runs only when the request names a URL.
5. The invented lifetimes are 12 hours in Varnish and 10 minutes in the CDN.

This change states no facts about the author.

## Impact

- `src/domain/`: the inspector, the Varnish pair, the prepared scenarios and new trace steps. The policy rules do not change.
- `src/mcp/`: one read tool. Import rules get stricter: neither `src/mcp/` nor `src/agent/` can import the inspector.
- `src/agent/`: the planner returns an outcome instead of always a plan.
- `src/ui/`: the report and the two new endings.
- No new dependency and no backend. It needs a deployment (G3) and no DNS change.
