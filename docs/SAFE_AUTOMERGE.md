# Safe automatic integration

This change is a security-policy candidate only. Do not label or automatically
merge it. An explicit repository-owner review and manual merge are required.
The merge workflow never checks out or executes proposed PR code.

## Two modes

- Default: existing independent maintainer approval for the exact head is
  required. Missing, stale, withdrawn or self-approval cannot pass.
- Opt-in solo maintainer: set the repository Actions variable
  `SOLO_MAINTAINER_MODE` to the exact value `true` after the transition below.
  No review or approval is simulated. The trusted default-branch workflow
  performs deterministic automated scope review plus all existing exact
  CI/evidence checks. A real request for changes still blocks automation.

Neither mode changes repository administration settings. Neither uses paid
AI services. Deterministic scope review is not expert independent human review.

## Controlled transition for a single owner

1. Keep all existing required checks and administrator enforcement. Wait for
   this policy candidate's full CI; do not enable auto-merge on the policy PR.
2. Disable the old **Safe PR verification and opt-in merge** workflow in
   Actions temporarily (this pauses merging, not security testing). Confirm it
   is disabled and no old merge run remains active. Check that no open PR has
   an unintended `safe-auto-merge` label. This avoids the weaker legacy
   workflow merging anything while the required human approval is being changed.
3. Edit the existing classic `main` protection rule: remove only the mandatory
   human approval requirement, keep pull requests required, keep `smoke` (Platform prototype checks), `fast-tests` (Fast platform feedback)
   required from GitHub Actions, keep up-to-date branches required, keep no
   administrator bypass, no force pushes and no branch deletion. This enables
   the sole owner to merge reviewed PRs; GitHub cannot guarantee an independent
   human review in this mode.
4. Either review and merge this exact green security-policy PR manually as
   owner, or stop in the current state and keep automatic merging paused.
   No policy change can merge itself.
5. Set the repository Actions **variable** (not secret)
   `SOLO_MAINTAINER_MODE=true`, then enable the upgraded merge workflow.
   Do not grant the workflow wider permissions or relax any other branch rule.
6. Verify protection metadata, workflow state and the mode explicitly. Request
   a test dry run or retain no opted-in PRs until the owner has checked the
   policy. Remove/set the variable to a value other than true to restore the
   independent-review gate, or disable this merge workflow to pause automation.

## What automatic merge still requires

- A same-repository, nondraft, opted-in clean PR with the existing
  `safe-auto-merge` label (only the maintainer may add it after scope review).
  No unresolved review request, blocking label or requested changes.
- In solo mode: complete textual patches, max 20 files / 2,500 total changed
  lines / 1,500 per file, permitted game source or documentation paths and
  append-only changes in known regression programs that the required workflows
  already run. Source changes require an added assertion in one of those
  test files. This is a conservative structural check, not a proof of
  semantic test quality. Tooling, workflow/policy changes, binary files,
  deleted/renamed files, truncated patches, unregistered test programs and
  test deletions/replacements need owner review. No automatic self-approval.
- Main must be protected for everyone with the expected named required checks;
  solo mode additionally verifies the selected GitHub Actions app id (15368).
  The candidate must contain the current main base, and the full exact-head,
  exact-base, exact-PR, same-repository workflows must succeed with all expected
  named job steps and an unexpired, nonempty expected evidence artifact.
- Recheck PR head, main base, label/protection and review status just before
  GitHub's SHA-guarded squash merge. Missing or changed evidence blocks the merge.
- Real-device FPS, visual quality and mobile playthrough still require
  separate evidence; static and CI checks are not a guarantee of harmless code.

Local regression tests exercise the actual inline workflow in both modes with
mocked read-only GitHub responses. They do not execute or authorize a real merge.
