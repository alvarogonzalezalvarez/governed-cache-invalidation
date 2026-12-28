# Proposal: Governed cache invalidation by tags over MCP

## Why

Tag-based invalidation across a CDN, an intermediate cache and an origin cache is
where cache governance is won or lost at scale: an over-broad tag purges half the
shop, an under-scoped plan leaves stale content in a lower layer, and an agent with
direct purge access amplifies both errors faster than a human. This demo makes the
governed alternative inspectable: an agent proposes an invalidation plan by tags, a
deterministic policy validates it, a human approves it, and only then an idempotent
executor purges layer by layer, with a full trace and evals in CI.

It is also the first personal project for the portfolio: deployed on its own
subdomain, linked from the portfolio as a case study (problem, spec, gates, evals),
it turns production experience with tag-based invalidation in Akamai, Varnish and
Redis into public, verifiable evidence.

## What changes

- New independent repository `governed-cache-invalidation`, deployed on its own
  subdomain of `alvarogonzalezalvarez.com` (proposed: `cache-lab.`), isolated from
  the portfolio site: own deployment, own spending limits, own blast radius.
- Synthetic eCommerce catalogue (products, categories, prices, campaign) with tags
  of different granularity (`product:123`, `category:shoes`, `price:es`,
  `campaign:sale`), deterministic seed and reset.
- Three in-memory simulated cache layers with distinct semantics: Akamai-style
  purge by tag, Varnish-style ban/xkey, Redis-style tag-to-keys index. No real CDN,
  Varnish or Redis in v1: the demo proves governance, not CDN operation.
- MCP server exposing read/plan tools only: `inspect_tag`,
  `estimate_blast_radius`, `plan_invalidation`. No execution tool is reachable by
  the agent; permissions are enforced by tool surface, not by prompt.
- Deterministic policy between plan and execution: protected tags, maximum blast
  radius, maximum tag cardinality, layer order that cannot re-cache stale content
  from a lower layer, explicit rejection reasons.
- Human approval gate in the UI: plan, affected objects per layer and policy
  verdict are visible before approve/reject.
- Idempotent executor after approval, with simulated partial layer failure and
  safe retry.
- Evals in CI with a deterministic fake model: correct plan, over-purge blocked,
  protected tag blocked, under-purge detected by verification, partial failure
  recovered. Metrics: plan precision, unnecessarily affected objects, residual
  stale content.
- Visible trace of every step: request, MCP calls, plan, policy, approval,
  execution, verification.

## Non-goals (v1)

- Real Akamai, Varnish or Redis; authentication or multi-user; persistence across
  sessions; multi-agent orchestration; streaming; analytics.
- Live LLM: v1 runs on a deterministic fake so evals are reproducible and cost is
  zero. A live, provider-independent LLM enters in v2, after an ADR covering
  provider-independent access and spending limits.

## Assumptions approved by the author (G1, 2026-12-26)

1. Name and subdomain: `governed-cache-invalidation` /
   `cache-lab.alvarogonzalezalvarez.com`.
2. Independent repository (not part of `ai-portfolio-platform`), reusing its
   workflow conventions: OpenSpec, human gates, deterministic verification.
3. Fake model in v1, live LLM in v2 behind the ADR and a spending cap.
4. No facts about the author are stated by the demo beyond the case-study text the
   author approves for the portfolio section.

## Impact

- New repository, new subdomain, new portfolio section entry linking to it.
- No change to the portfolio site's behaviour contract; the portfolio change that
  adds the personal-projects section is a separate OpenSpec change there.
- DNS for the subdomain is created by hand by the author (gate G4); no agent
  touches DNS or Cloudflare dashboard settings.
