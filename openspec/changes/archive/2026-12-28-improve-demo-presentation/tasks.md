# Tasks: Improve the presentation of the demo

Each task names the check that proves it is done.

## 1. Clean runs and refill

- [x] 1.1 Start every scenario from a new world and remove `reset` from the session.
  Check: unit tests for a run after a rejected one, the same scenario twice, an undecided
  plan and a planner failure.
- [x] 1.2 Add the refill to the domain and extend the import rule of `src/mcp/` to it.
  Check: unit tests for a correct plan, a stale copy that spreads from Redis, and an
  approved plan run again after the refill; `pnpm check:lint` fails on a temporary import
  of the refill from `src/mcp/`.
- [x] 1.3 Run the refill and the second verification from the session and record both in
  the trace. Check: unit tests for a completed run, a rejected one, and a partial failure
  that refills only after its retry.
- [x] 1.4 Report stale content after the refill in the evals, keeping every current metric
  and its value. Check: `pnpm test`, with 1 and 3 stale copies in the under-purge eval.

## 2. Run panel

- [x] 2.1 Group the affected objects by object, and drop the amount from the price titles.
  Check: unit tests for products 101 and 103 and for the VAT change.
- [x] 2.2 Build the static skeleton with the explanation, the scenarios, the definitions and
  the breakdown of the shop, counted from the catalogue. Check: browser tests of "The page
  explains itself" and "Vocabulary is defined".
- [x] 2.3 Build the panel for accepted, rejected, declined and outdated plans, with the
  collapsed list and the trace. Check: browser tests of "Rejected plans show what was
  attempted", "Affected objects are listed once" and "Trace on demand".
- [x] 2.4 Show the result per layer, the partial failure and its retry. Check: browser tests
  of "Result per layer" and "Every scenario starts clean".

## 3. Visual design and access

- [x] 3.1 Style the page in light and dark, for desktop and phone. Check: browser tests of
  "Run panel without searching" and of the narrow screen, at the sizes in the spec.
- [x] 3.2 Move the focus to the outcome after each action. Check: browser tests of the focus
  with the keyboard only, and of the contrast in both schemes, without a new dependency.
- [x] 3.3 Take screenshots of every state at 1280×800 and 390×844, in both schemes, and show
  them to the author. Check: the author accepts the visual result.

## 4. Integration

- [x] 4.1 Run the full verification. Check: `pnpm verify` passes, and every assertion that
  changed is in the table of design D8.

## Workflow follow-up

- Reviewed with a clean context, and archived in the same branch as the implementation.
- The author merges (G2) and deploys (G3), then runs `pnpm test:http` against the published
  address.
