# Design: Inspect after the refill

## Context

`Session` runs the inspection when a run starts and keeps its report in the trace. When an execution completes, it verifies, refills and verifies again. The page always shows the only report there is.

Throwaway tests on the current code ran a second inspection after the refill:

- **Products 108 and 114 with the plan of the fake**, also with a failure and a retry in each layer: every copy equalled the fresh answer, both nodes were seen, and the inspection stored one copy, in the node that the refill had not reached. The number of objects in each layer and the stale ones did not change.
- **Product 108 with a plan for `product:109`**: the CDN and one node were still different, and verification found 1 stale object.
- **Product 114 with a plan for `product:115`**: every copy was still incomplete, and the report attributed one Varnish copy to the first inspection.

## Decisions

### D1. Order: refill, inspection, verification

The inspection can store a copy, so it is one more thing that changes the caches. Running it before the last verification keeps two current properties: the verification describes what the layers finally hold, and it is the last step of the trace.

Alternative: inspect at the very end. The trace would then end with a step that nothing verifies.

### D2. When it runs

Only when the request names a URL and the execution completes, which includes a retry that completes it. After a partial failure the run is not over and nothing has been refilled, so the first report stays until the retry.

It uses the inspector of the session, which already has the log of the copies that it stored. When the plan purges the inspected page, no copy of the first inspection survives. When it does not, the second report attributes to an earlier inspection the copy that the first one stored, which is correct and needs no special case.

### D3. Out of reach of the agent

The connection of the agent is closed before the visitor can approve, and `read_inspection` returns the report that was passed when the server was created. Nothing changes in `src/mcp/` or in the import rules.

### D4. Two reports on the page

Each inspection step of the trace says its moment: before the plan or after the refill. When the second exists:

1. Its conclusion takes the place of the first, titled "Inspection after the purge".
2. One sentence says that the inspection covers this URL and the verification every object.
3. Its full report takes the place of the first, with its footprint, its limits and the definitions of node and fresh answer.
4. The first report goes under it in a closed `details` titled "Inspection before the purge", with its conclusion, its footprint, its limits and the text "Before this run", which explains the state that it found. It does not repeat the definitions.

Without a second inspection, everything stays where it is today.

The heading of the panel still depends only on the verification. If the purge did not cure the page, the heading already says how many objects are stale, and the conclusion in view names the copies that are not equal.

Ids in the markup have to be unique, because both reports are in the page.

### D5. Node numbers

The inspector tells two nodes apart by the id of the stored object, and numbers them as they answer. A purge removes those objects, so nothing links a node of the first inspection to one of the second. Real answers would not tell either, unless the servers added a header with their name.

Every report says so among its limits, with one wording for all. It already applies to the scenario of product 120, which starts with an earlier inspection. The page does not show arrows, changes or pairs between the nodes of the two reports.

Alternative: number the nodes from the simulation, which knows them. The report would claim to know something that its requests cannot tell.

### D6. Sentences about full and fresh caches

The text about the refill is made of sentences that do not exclude each other:

- **Always:** "The next visits stored the purged objects again. Each visit reached one of the two Varnish nodes: the other stores its own copy when a request reaches it." It does not say "from the shop", because a layer that kept a fresh copy can answer: with a plan for `product:103` after the VAT change, the shoes listing comes back from Redis.
- **One for each old copy that spread**, as today: which object, which layer kept it and which copied it.
- **One with the number of stale objects that the refill did not store again**, if there are any: the plan did not reach them. An object that spread is not counted here.
- **"Every copy is fresh again"**, only when neither of the previous two appears.

Both problems can happen at once. With a plan for `product:103` after the change of the legal footer, 29 objects are stale: the shoes listing spread from Redis, and the plan did not reach the other 28. The fake never produces this and a real model can. Choosing the sentences is a pure function, so that unit tests cover it.

The heading of the first view becomes "Every cached copy is fresh". The specification keeps the idea of a full layer, and says what it means: the layer holds every object, although one of its nodes may be empty.

### D7. Assertions that may change

| Test | Change |
|---|---|
| `tests/evals/scenarios.test.ts` | The steps of "old copy in one node" and "missing field" gain `inspection` between `refill` and the last `verification` |
| `tests/unit/*`, `tests/browser/*` | New cases only |

Any other changed assertion is a finding for the review.

## Risks / Trade-offs

- **The panel gets longer.** → The first report is closed by default, so the page gains one line and one sentence.
- **A visitor may think that the second inspection proves the whole purge.** → The page says that it covers one URL and that the verification covers the rest.
- **"The inspection stored a copy" may look like a fault.** → It is the footprint that the first report already declares, and it shows why a node can be empty after a refill.
