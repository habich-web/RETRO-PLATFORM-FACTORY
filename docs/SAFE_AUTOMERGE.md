# Safe automatic integration

This change is a security review candidate, not permission to merge its own
pull request. The workflow never checks out or executes a proposed PR's code.
A workflow/policy change must be independently reviewed and merged manually.

Before enabling automatic integration, the repository owner must set and verify
protection on main with required checks: `smoke` (Platform prototype checks), `fast-tests` (Fast platform feedback). Apply it to administrators
too, require an independent approving review, dismiss stale approvals, require
the branch to be up to date, and prevent force pushes and deletion. Review
bypass rights, workflow permissions, secrets and runner isolation separately.
If branch protection metadata does not establish required checks (including
ruleset-only configurations not exposed in the branch response), the gate fails
closed. Repository settings are not changed by this PR.

For each eligible PR the gate reads the fresh PR and main tip, checks
ancestry, verifies a real independent maintainer approval for the exact head,
then checks the expected workflow path, exact PR number/head/base,
required job and step successes, and an unexpired nonempty artifact from the
required workflow itself. It rejects workflow and merge-policy changes
(including renamed files). It re-reads head, base, label and reviews before using
GitHub's head-SHA guarded squash merge API. Only authorized users may apply
the safe-auto-merge label; it is not sufficient by itself. Fork-triggered
workflow runs cannot start the privileged job.

Existing PRs authored by the repository owner's account require a different
maintainer with verified write permission for independent review. A passing
build or approval of an old commit does not grant authorization. If permission
or protection information cannot be verified, automation must not merge.
A real device FPS or mobile playthrough still requires separate evidence.

Local regression tests exercise the exact inline workflow code with mocked,
read-only GitHub responses. They do not execute or authorize a real merge.
