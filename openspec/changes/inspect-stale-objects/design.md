# Design: Inspect stale objects

## Context

`Session` inspects again after the refill only if the trace already has an inspection, that is, if the request named a URL. The page assumes at most one report before the plan and one after the refill.

A throwaway prototype on a copy of the current code gave these facts:

- **`rename-103`:** `/es/category/shoes` is different in the CDN, both Varnish nodes and Redis. The Redis entry has every tag of the listing except `product:103`. The inspection stored one of those old copies, in the node that the refill had not reached.
- **Legal footer with a plan for `product:103`:** 29 stale objects, of which the refill spread one, the shoes listing.
- **`price-101` with a plan for `product:102`:** 2 stale objects, the page and the price of product 101, and none spread.
- **Products 108 and 114:** the page of the request is the only stale object at the start. A purge creates no stale object, so no plan can leave a different one.
- In every case the stale objects were the same before and after the inspection.

## Goals / Non-Goals

**Goals:** one rule that a pure function can express; the cause of a stale object visible without the trace; no new state in the session.

**Non-Goals:** finding the cause by code. The report shows the tags, and the sentence about the refill already explains the missing one.

## Decisions

### D1. The rule

After the refill, the session builds a list of at most two URLs and inspects them in this order:

1. The URL of the request, if there is one.
2. The chosen stale object, if something is stale and the URL of the request is not.

The stale objects come from the verification that follows the completed purge, which is already in the trace. Neither the refill nor an inspection changes which objects are stale: they store copies of versions that a layer already held or that are current. No extra verification step is needed, and the order of the trace stays: purge, verification, refill, inspections, last verification.

### D2. The choice

A pure function in `src/domain/` receives the catalogue, the stale objects and what the refill stored, and returns a key or nothing. An object was spread when it is stale and the refill stored a copy of it that did not come from the shop. The view of the refill uses the same definition, so both share it.

The fixed order is that of the catalogue. The lists of the verification are sorted with `localeCompare`, which depends on the language of the browser, so they are not used as the order.

Alternative: the object with most stale copies. Rejected because it often ties and explains nothing better.

### D3. Two current reports

The first current report keeps its place and its title. When a stale object was inspected:

1. Its conclusion, with its URL, goes with the other one before the plan, or in its place when the request names no URL.
2. One sentence says why it was inspected, with one of two reasons: "the refill spread its old copy" or "it is still stale and the refill spread no other object".
3. The same sentence gives the number of the other stale objects, taken from the last verification: "No other stale object remains" or "28 other stale objects remain".
4. Its full report goes after the first one, with its own footprint and limits.

The definitions of node and fresh answer appear once, after the last current report. The sentence about what an inspection covers also appears once. With two reports it cannot say "this URL only", so it says that each inspection covers one URL; with one report the current text stays. Ids stay unique.

The view knows which report is which by comparing its URL with that of the request, so the trace needs no new field.

### D4. A case that only tests reach

"Another object changes while the plan waits" gives two inspections. The approval stays valid, because it depends on what the layers hold and a content change does not touch them. **With the current scenarios this case is reached only in tests:** the page has no way to change content during a run, and no planner can produce the case by itself. The test changes the content of `product:103` between the start and the approval. A session test covers the trace, and a unit test covers what the view shows, because the browser tests cannot change the content either.

The runs with an injected planner are also tests only, as in `inspect-after-refill`.

### D5. Title of the collapsed report

It is computed from the report: the copies that have a state from before the inspection, and how many of them are not equal. Incomplete copies count as not matching. In product 114 the report has four copies, but the inspection stored one of them, so the title says 3 of 3.

There is one wording for every count. Each cache of the demo holds every object when the first inspection runs, so the total is never under 3 and needs no singular.

### D6. Steps and vocabulary

- The first step is one more item of the same list. The dashed border and the words "if the request names a page" mark it as a branch.
- The vocabulary goes at the top of the column of the scenarios, after the sentence "55 objects, each copied in three caches so that the shop answers fast". The number of objects comes from the catalogue. The section "The 55 objects of the shop" keeps only the breakdown.
- Each term goes on the same line as its definition. Measured in the prototype, with the new step in place:

| Bottom of the first scenario | 1280×800 | 390×844 |
|---|---|---|
| Term above its definition, as now | 712 px | 839 px |
| Term on the line of its definition | 652 px | 778 px |

The first layout leaves 5 px on a phone, which another system font could use up. The second leaves 66 px.

The prototype used a shorter sentence, "55 objects, each copied in three caches". The approved one should take one more line, 24 px, which would leave about 42 px on a phone. This is an estimate: task 3.2 checks the result.

### D7. Existing assertions that change

The existing tests ran against the prototype, and only these two failed:

| Test | Change | Why |
|---|---|---|
| `tests/evals/scenarios.test.ts`, "under-purge detected" | Its steps gain `inspection` between `refill` and the last `verification` | The run now inspects the shoes listing. Its metrics do not change |
| `tests/browser/interface.spec.ts`, "the vocabulary and the objects of the shop are defined" | The terms `Tag` and `Stale` are expected above the scenarios instead of in the section of the 55 objects | They moved. The test keeps the exact list of terms |

The test "does not run when the request names no URL" keeps its assertion, and its name gains "and nothing is stale". Everything else is new cases. Any other changed assertion is a finding for the review.

The prototype did not draw two current reports or the sentence with the reason, and ran the browser tests on `vite preview` instead of the Workers runtime.

### D8. Edits that `plan-with-live-model` needs

There is no conflict between the deltas. That change replaces "The page explains itself" and "Runs that end without a plan", and this one does not touch them: the new step is a requirement of its own. The author decides on these edits, which this change does not make:

1. **`live-planning`, "Text of the request"** says "The URL that is inspected SHALL be that of the scenario". It has to say "The URL that is inspected before the agent plans", because a live run can also end with the inspection of a stale object.
2. **`design.md`:** the choice of planner has to go below the scenarios or be very small. Above them there are about 42 px left on a phone (D6).
3. **`handoff.md`:** this change has to be archived first, and the sessions have to read ADR 0005.

## Risks / Trade-offs

- **The inspection puts an old copy in the second Varnish node.** → The report declares it. Verification counts objects and not nodes, so no figure changes.
- **The visitor may think that only one object is stale.** → The sentence with the reason gives the number of the others.
- **The panel of `rename-103` gets longer.** → The heading still tells the result first, and the outcome has to stay visible without scrolling.
- **The branch with two inspections is code that the page never runs today.** → It is part of the rule, tests cover it, and a live model does not make it reachable either.
