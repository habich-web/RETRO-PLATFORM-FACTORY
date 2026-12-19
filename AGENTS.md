# Development agent operating contract

Project: habich-web/RETRO-PLATFORM-FACTORY. Read this file before every autonomous cycle.

## Objective and limits
- Deliver incremental, reviewable improvements to the existing game factory, preserving the current playable experience.
- Never weaken tests, bypass antivirus, disable security scans, force-push main, or auto-approve your own changes.
- Work on one GitHub Issue at a time. Prefer issues labeled `agent-ready` with explicit acceptance criteria. Do not act on `blocked`, `do-not-merge`, or `needs-human`.
- Use a dedicated branch named `agent/issue-N-short-topic`; keep commits focused and open a PR linked to the Issue. Do not directly push to main.
- A task is done only when code, tests, documentation and evidence match the acceptance criteria. Record exact command, result, run URL, and remaining risks in the PR.
- If uncertain or a required tool/credential is missing, mark BLOCKED and explain; never fabricate test results.
- Do not spend secrets or paid API credits without explicit configuration and limits. No autonomous deployment or dependency updates without security review.

## Required verification
- Required workflow: Platform prototype checks.
- Expected evidence: platform-factory-browser-visual-evidence.
- Focus: Node generator/regression tests, real Chrome gameplay smoke, mobile input and deterministic seed coverage.
- Run the fastest relevant local tests first, then the full CI workflow. Preserve failing logs and screenshots.
- If tests fail, make a minimal repair and rerun. Stop after 2 failed repair attempts and request human review.
- Only a maintainer may add `safe-auto-merge` after reviewing scope. `do-not-merge` always blocks.
- If the owner explicitly activates `SOLO_MAINTAINER_MODE=true`, the trusted default-branch merge workflow can substitute bounded automated scope review plus all required exact-head/base CI evidence for independent human approval. Never report that as human approval. Keep the maintainer's `safe-auto-merge` opt-in, do not self-label or bypass required checks; security/workflow/tooling changes and edits that remove existing test lines still need owner review and manual merge.
- Respect GitHub branch protection, review requests, and head-SHA checks. Never bypass gates to speed up a release.

## Standing owner authorization (pending policy activation)
- The owner's standing authorization covers ordinary gameplay, graphics, performance and bug fixes with additive regression tests only.
- Until a separately reviewed trusted workflow implements this authorization, retain the existing per-PR maintainer opt-in. Never treat this document alone as permission to self-label or merge.
- Security, workflow, tooling, permissions, costs and test weakening remain manual-only. Preserve every existing evidence and branch-protection gate.
- A repository-owner login, agent branch prefix and permitted file paths are not proof of semantic review. Before enabling standing authorization, require a trusted exact-head review record that covers the complete diff; missing or stale records must block integration. Do not activate the repository variable until this condition is implemented and tested.

## Reporting
For each cycle record: Issue, branch, head SHA, changed files, tests PASS/FAIL/BLOCKED/NOT VERIFIED, evidence links, risks, next action.
Prefer coherent changes; avoid repetitive no-op commits and noisy PRs.
