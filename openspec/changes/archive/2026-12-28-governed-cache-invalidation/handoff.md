# Handoff to Claude Code: governed-cache-invalidation

## Before delegating (author, gate G1)

1. Approve or amend the assumptions in
   `openspec/changes/governed-cache-invalidation/proposal.md`:
   independent repository, subdomain `cache-lab.alvarogonzalezalvarez.com`,
   live LLM only in v2 after the ADR, layer execution order
   Redis → Varnish → Akamai.
2. Create the empty repository `governed-cache-invalidation` and copy the
   `openspec/` tree from this handoff into it.
3. Seed `AGENTS.md` / `CLAUDE.md` from `ai-portfolio-platform`, adapted:
   human gates G1–G5, no push/merge/deploy/DNS by the agent, deterministic
   verification, no facts about the author without approval.
4. Work on a branch, never directly on `main`.

## Implementer session (clean context, implementation model)

Paste as the first prompt:

```text
Read AGENTS.md, then the OpenSpec change at
openspec/changes/governed-cache-invalidation/ (proposal.md, design.md,
specs/cache-invalidation/spec.md, tasks.md). The proposal is approved (G1).

Implement tasks.md in order, one section at a time. For each task, run the
check named in the task and tick the checkbox only when the check passes.
Stop and ask if the spec is ambiguous or a decision is missing; do not invent
scope. Non-goals in proposal.md are binding: no real Akamai/Varnish/Redis, no
auth, no persistence, no live LLM in v1.

Hard limits: do not push, merge, deploy, touch DNS or Cloudflare settings, or
read secrets. Local commits per completed section are fine.

When all sections are done, run the full verification (unit tests, MCP
contract test, eval suite, openspec validate --all --strict) and report:
what was built, which checks passed with their output, and anything you
deviated from in the spec and why.
```

## Reviewer session (separate clean context, review model)

Paste as the first prompt, after the implementer finishes:

```text
Read AGENTS.md and the OpenSpec change at
openspec/changes/governed-cache-invalidation/. Review the branch diff against
the spec only: requirement by requirement, scenario by scenario. Report
mismatches, untested requirements, scope creep beyond the non-goals, and any
place where the agent could reach an execution tool. Do not fix anything;
report findings ordered by severity.
```

## Author gates after delegation

- G2: merge to `main` only after the reviewer findings are resolved.
- G3: production deployment approval.
- G4: DNS for the subdomain, created by hand.
- G5: portfolio case-study text about the author.
