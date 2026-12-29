# Tasks: Inspect before planning

Each task names the check that proves it is done. ADR 0003 must be accepted before section 1.

## 1. Two nodes, bodies and time

- [ ] 1.1 Give Varnish two nodes behind a seeded balancer (D3). Check: unit tests for a purge that reaches both nodes, an object stale in one, and a fingerprint that changes with either; the existing unit tests and evals pass unchanged.
- [ ] 1.2 Give each object a URL and named fields, and each copy an age and an id (D2, D4). Check: unit tests for the URL mapping in both directions, a changed field and an added field.
- [ ] 1.3 Replay past events on a fresh world (D5). Check: a unit test per prepared scenario asserts what each layer and node holds.

## 2. Inspector

- [ ] 2.1 Write the inspector behind its narrow interface, with the import rules of D1. Check: a unit test per scenario of `cache-inspection`, and `pnpm check:lint` fails on a temporary import of the inspector from `src/mcp/` and from `src/agent/`.
- [ ] 2.2 Check the report against the truth. Check: for every object of the shop, in each starting state that names a URL, the copies that the report calls different or incomplete are those with an old version.

## 3. Planner and MCP

- [ ] 3.1 Add `read_inspection` to the MCP server. Check: the contract test lists four tools, and layers and nodes are identical after calling it.
- [ ] 3.2 Return an outcome from the planner, run the inspection before it, and extend the trace (D7). Check: session tests for the three outcomes, the contradiction and a planner failure.
- [ ] 3.3 Teach the fake the four new requests and add their evals. Check: `pnpm test` runs nine eval scenarios, and only the assertions of D8 changed.

## 4. Interface

- [ ] 4.1 Show the report, the two endings without a plan, and the scenarios in two groups. Check: a browser test per new or changed scenario of `demo-interface`, including 320 and 390 pixels, both colour schemes and the keyboard.
- [ ] 4.2 Stop and show the author screenshots of `old-name-108`, `check-120` and `some-price` on a phone and on a desktop. Check: the author accepts them.

## 5. Close

- [ ] 5.1 Update the README, and the structure section and tool list of `AGENTS.md`. Check: every path and command that they name exists.
- [ ] 5.2 Run `pnpm verify`. Check: it passes.

## Workflow follow-up

- Review with a clean context, with the prompt in `handoff.md`.
- The author merges (G2) and deploys (G3). After that, `CONTRACT_BASE_URL=https://cache-lab.alvarogonzalezalvarez.com pnpm test:http` passes.
- Archive the change before starting `plan-with-live-model`.
