# Proposal: Inspect stale objects

## Why

The inspection after the purge runs only when the request names a URL, which today means only in the group "Something looks wrong". "Product 103 has a new name" ends with the shoes listing stale in every cache, and the page never shows its copies, nor the missing tag that explains them. What gets inspected should follow from the result of the run, not from the group of the scenario.

The page also describes an older system: its steps do not mention the inspector, the collapsed report does not say what it holds, and the words "tag" and "stale" are defined after the scenarios that need them.

## What Changes

- **One rule for the inspection after the refill**, in every completed run:
  - The URL that the request names is always inspected again, also when nothing is stale.
  - If verification finds stale objects and none of them is that URL, one of them is inspected too: one that the refill spread, otherwise the first in a fixed order.
  - At most two inspections, and the same run always chooses the same object.
- **The page explains the choice**: why that object was inspected, and how many other stale objects remain.
- **A first step at the top of the page**: "Inspector diagnoses, if the request names a page", drawn as a branch.
- **A summary in the title of the collapsed report**, such as "Inspection before the purge: 2 of 4 cached copies did not match the shop".
- **Tag and stale are defined above the scenarios**, after the sentence "55 objects, each copied in three caches so that the shop answers fast". The breakdown by kind stays where it is.

On the page, "Product 103 has a new name" is the only scenario that gains an inspection. No plan, verdict or metric changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cache-invalidation`: what is inspected after the refill, and its place in the trace.
- `demo-interface`: the inspected stale object, the title of the collapsed report, the step of the inspector and the place of the vocabulary.

## Non-goals

- More inspections before the plan. In "Something changed" the open question is the reach, which `inspect_tag` answers. Inspecting every changed object would store copies in Varnish, and in `some-price` the URL would reveal the product that the agent must ask about.
- Inspecting every stale object, or letting the visitor choose one.
- Inspecting after a partial failure, a rejection, an outdated approval or a run without a plan.
- Giving these reports to the agent, or planning again from them.
- Repairing the missing tag.
- Any change in the policy, the executor, the MCP tools, the answers of the fake or the layout of the trace.
- A new scenario on the page.
- Editing `plan-with-live-model`. What it needs is listed in `design.md`, D8.

## Assumptions approved by the author (G1, 2026-12-29)

1. ADR 0005 amends one detail of ADR 0004: which URLs are inspected after the refill. Everything else in ADR 0003 and ADR 0004 stays in force.
2. The fixed order is that of the catalogue: products from 101 upwards, each one followed by its price, then the listing of their category. It also decides between several objects that the refill spread.
3. When the page that the request names is itself still stale, no other object is inspected. The page still gives the number of the other stale objects, as it does today.
4. When both inspections run, the page that the request names goes first.
5. The inspection of a stale object can store one more old copy, in the Varnish node that had none. The report declares it.
6. The sentence above the scenarios is "55 objects, each copied in three caches so that the shop answers fast". It replaces "Three caches hold a copy of each one, so that the shop answers fast", which goes away. The author chose this wording when approving.

Decided by the author before the approval: the case with two inspections is specified as "the content of another object changes while the plan waits for approval".

This change states no facts about the author.

## Impact

- `src/domain/`: one new pure function, which chooses the stale object.
- `src/ui/session.ts`: which URLs are inspected after the refill.
- `src/ui/views.ts`: the second current report, its reason and the title of the collapsed one.
- `src/ui/app.ts` and `src/ui/styles.css`: the first step and the vocabulary.
- `README.md` and one line of `AGENTS.md`.
- Two existing assertions change. `design.md`, D7, lists them.
- It goes before `plan-with-live-model`, which needs small edits. There is no new dependency.
- It needs a deployment (G3) and no DNS change.
