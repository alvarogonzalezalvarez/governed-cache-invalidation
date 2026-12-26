@AGENTS.md

## Claude Code specifics
- Start Claude Code from the repository root.
- Use Plan Mode only for non-trivial work that has no approved proposal. Implementing an approved change does not need it.
- Models: Opus writes proposals and ADRs, Sonnet implements approved changes, both at medium effort. Suggest Opus for implementation when a spec cannot settle the result, such as visual design, or after Sonnet stops on the same failure twice.
- Review: once `pnpm verify` passes, the implementing session launches one subagent with `model: opus` as the reviewer of step 5. The author has authorized this, so do not ask. Give it the change id, the branch and the reviewer prompt in the change's `handoff.md`, not your own conclusions.
