# Proposal: Group the inspection with the outcome

## Why

The reader gets the conclusion of the inspection under the outcome, and its detail far below, after the plan, the table and the definitions. To check a verdict they have to leave it. The conclusion also says which copies are different and not why, although the run already holds the answer.

## What Changes

- **One order for the result panel**, before and after approving: outcome, inspection, plan and decision, results, trace.
- **The report opens where its summary is.** Each inspection has its own control right below its summary, closed at first: "Show the inspection: copies, footprint and limits". When open, it says "Hide the inspection: copies, footprint and limits".
- **The cause in the summary.** For `rename-103`: "This object was inspected because the refill spread its old copy from Redis, which lacks the tag `product:103`." It is computed from the run.
- **One more definition**, "Refill", after a refill only.
- **All the definitions of the panel in one list**, after the results or, before there are any, after the decision, so that "node" and "fresh answer" are not hidden with a closed report.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-interface`: the order of the panel, reports on demand, the cause in the summary and the definition of refill.

## Non-goals

- Any change in the policy, the executor, the MCP tools, the answers of the fake, what is inspected, the text of the reports or the content of the trace.
- Shortening the sentence about the refill below the table, which also gives the cause.
- Any change in the requirements of `plan-with-live-model`.

## No ADR

ADR 0003, 0004 and 0005 decide who inspects, when, and which URLs. None of them says where the page shows a report, and nothing here changes what they decide. The layout is easy to undo.

## Decisions approved by the author (G1, 2026-12-30)

1. **The summary of a stale object is short, not one or two lines.** It has the conclusion, the cause and the number of other stale objects, in this order. The number is given only when any remains, so "No other stale object remains" goes away. The author confirmed this change of the requirement "The inspected stale object is explained" on 2026-12-30. In `rename-103` the summary takes 4 lines on a desktop and 7 on a phone.
2. **"Node" and "Fresh answer" leave the report** and join the other definitions. They are shown whenever the summary uses those terms, also before approving, when there is no table of results.
3. **What the request does not place.** The reasons of a rejection, "The policy had accepted this plan" and the explanation of a run without a plan stay under the title, as part of the outcome. The sentence about what an inspection covers stays in view, after the last control. The retry stays with the results. The definitions go between the results and the trace.
4. **The cause also covers the page that the request names**, with a new sentence: "This page is still stale because the refill spread its old copy from Redis, which lacks the tag `product:108`." No scenario of the page reaches it today. Only tests do.
5. **Every control has the same visible text**, and its accessible name adds the inspected URL after it: "Show the inspection: copies, footprint and limits for /es/product/108".
6. **An open report closes when the run changes**, for example after approving, as the trace does today.
7. **The edits of `plan-with-live-model`** listed in `design.md`, D8, are made together with this proposal.

## Assumptions

- `plan-with-live-model` starts after this change is archived.

This change states no facts about the author.

## Impact

- `src/ui/views.ts`: the order, the controls, the cause and the definitions.
- `src/ui/styles.css`: the control and its report.
- `tests/unit/panel.test.ts`, `tests/browser/inspection.spec.ts` and `tests/browser/interface.spec.ts`. `design.md`, D7, lists every existing assertion that changes.
- No new dependency. It needs a deployment (G3) and no DNS change.
