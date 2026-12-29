# Design: Inspect before planning

## Context

Three layers live in memory in the visitor's browser (ADR 0001). Each holds one copy per object, identified by a content version, and nothing has a URL, an age or a body. See `proposal.md` for the motivation and ADR 0003 for who runs the inspection.

## Goals / Non-Goals

**Goals:** a report whose every line can be checked against the simulated state; no change in the numbers of the five current scenarios.

**Non-Goals:** a faithful copy of any product. Header names are used where they are public and help a reader who knows them.

## Decisions

### D1. The inspector sees a narrow interface

`src/domain/inspector.ts` receives four functions and nothing else: request through the CDN, request through the balancer, read the Redis entry of a key, and ask the shop. It never receives the layers. An import rule stops it from importing them, and stops `src/mcp/` and `src/agent/` from importing it. Without this, the simulation would tempt the code to peek, and the report would prove nothing.

Answers carry what a real one would: state, `Age`, tags, `X-Varnish` and a body of named fields. Only the shop returns `s-maxage` (Varnish) and `Edge-Control` (CDN), so the inspector has to ask it for the lifetimes.

### D2. Telling the nodes apart

[`X-Varnish`](https://http.dev/x-varnish) has one id on a miss and two on a hit, and the second is the request that stored the object. The simulation gives every stored copy an id that is unique across nodes. A miss is identified by its own id, because that request is the one that stores the copy.

Two different ids prove two nodes only while nothing expires or is purged between requests, which holds here because time stands still during a run. With a fair balancer, 8 requests miss one of the two nodes about 0.8% of the time (2 × 0.5⁸). The balancer is seeded, so every scenario gives the same answer; a test forces the bad case.

### D3. Varnish stays one layer

`VarnishLayer` keeps its interface and holds two nodes inside. `copies()` returns each key once, with the oldest version that any node holds. Policy, blast radius, executor and MCP tools do not change, and the current results stay at 55 objects and 3 purged. The fingerprint covers both nodes, so an approval notices a change in either.

Alternative: five layers instead of three. Rejected because the policy and the interface reason about layers, and the nodes are not separate decisions.

During a refill, the balancer sends the visit to one node, as in reality. The other stays empty for that object.

### D4. Fields instead of versions in the report

Verification keeps comparing versions, which the inspector cannot see. The inspector compares bodies. Each object gets a small set of named fields derived from its version, and a content change either gives a field a new value or adds one. Tests check that both views agree on which copies are not current.

### D5. Prepared scenarios

A request may bring a list of past events (change, purge, inspection) that is replayed on a fresh world with a simulated clock.

| Request | Starting state | Outcome of the fake |
|---|---|---|
| `old-name-108` | The three objects of product 108 were renamed and refreshed, but its page is still old in one Varnish node, and in the CDN 4 minutes ago | Plan: `product:108` |
| `size-guide-114` | The page of product 114 gained the field `sizeGuide`, and no copy has it | Plan: `product:114` |
| `check-120` | No content change. An inspection 2 hours earlier filled both Varnish nodes | No purge needed |
| `some-price` | The price of product 110 changed. The request does not say so | Question |

The first three name a URL, such as `/es/product/108`. URLs are a one-to-one mapping from object ids.

### D6. Footprint from a log, not from ages

The inspector appends to a log the ids of the copies that its requests stored. A later inspection looks the ids up. Matching ages would be a guess: another visitor could have made a request at the same time.

### D7. Outcome of the planner

`Planner.plan` returns a tagged union: `plan`, `no-purge` with a reason, or `question` with its text. The session validates it. `no-purge` is compared with the report by plain code, so a wrong "all is well" cannot pass unnoticed.

The content change now happens before planning, because the inspection needs it. If the planner fails, the session replaces the world with a clean one, which keeps the behaviour that `session.test.ts` checks today.

### D8. Assertions that may change

| Test | Change |
|---|---|
| `tests/contract/mcp.test.ts` | Four tools instead of three |
| `tests/evals/scenarios.test.ts` | New rows only |
| `tests/unit/session.test.ts` | Reads the plan from the outcome; no expected value changes |
| `tests/browser/*.spec.ts` | New cases only |

Any other changed assertion is a finding for the review.

## Risks / Trade-offs

- **Nine scenarios may be too many for the first view.** → Two groups: "Something changed" and "Something looks wrong". The first scenario stays visible without scrolling.
- **The report can bury its conclusion.** → The conclusion goes first and mentions every copy that is not equal. The author sees screenshots before the interface is finished.
- **A visitor may take the simulation for a measurement of real products.** → The page already says that everything is simulated, and the report repeats its limits.
