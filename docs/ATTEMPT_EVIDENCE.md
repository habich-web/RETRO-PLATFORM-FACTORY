# Opt-in local stage attempt evidence

The browser prototype has an optional recorder for real fixed-step simulation
events. Normal play is unchanged and no attempt data is collected by default.
An automation/test runner enables recording by adding `qa-evidence=1` to the
page URL (with the existing seed, theme and hero parameters). Both the regular
and offline browser build use the same runtime; no network, extra storage,
external dependency or automatic upload is introduced.

The enabled page exposes a read-only API at `window.PlatformAttemptEvidence`:

- `snapshot()`: copies of finalized attempts, active attempt (if any), and an
  overflow flag. IDs are unique in the current page; do not combine reloaded
  page sessions without separate identity. Each row includes seed, root seed,
  root theme, campaign stage/mode, world theme, hero class, movement profile,
  starting health, simulated frames and termination reason.
- `finishIncomplete()`: ends recording of the active attempt as incomplete,
  e.g. at a deterministic bot timeout. It does not stop or change gameplay;
  the next stage/retry starts a fresh attempt.
- `csv(context)`: outputs finalized attempts for one exact context (use the
  context object from a snapshot). The API rejects a mismatched/missing
  context, an in-progress attempt of that context, empty evidence, and
  overflow; it does not silently mix seeds or movement/hero settings.

CSV columns: attempt_id,completed,jumps,landings,falls,collisions.

Counting definitions:
- Jump: a successful ground/coyote/buffer or deliberate mid-air input jump,
  not a press rejected by the physics, automatic spring bounce, stomp or spawn.
- Landing: the first actual surface contact after a recorded input jump or
  jump chain; a double jump counts two impulses and at most one landing.
  A damaging event or respawn invalidates the pending landing. Continuous
  ground contact and teleport-to-checkpoint do not count.
- Fall: a real out-of-world gap respawn; not every airborne frame or a normal
  descent.
- Collision: a damaging hazard/enemy contact accepted by the existing health
  handler, not invulnerability frames, platform support, or parries.
- Completion: only the existing defeated-boss AND actual portal-overlap win
  condition. Retry/new stage closes the previous non-empty attempt as
  incomplete; an explicit timeout also counts as incomplete. A zero-step
  page load is not an attempt.

The recorder preserves up to 256 finalized attempts per enabled page; it
refuses export rather than silently dropping data after overflow. A result is
producer-declared browser evidence, not cryptographic attestation or
authorization to release a game.

## Verification

The existing browser runtime regression suite verifies counters, portal-only
completion, a real fixed-step state equivalence check with recording disabled,
context isolation, bounded attempts, pause/respawn, and immutable snapshots.
Staged portal and hazard fixtures exercise the exact runtime conditions; they
are not full gameplay playthroughs.

The real Chrome smoke adds a controlled input probe: ten attempts stopped
after three successful standing jumps each, from the actual spawn, with a
real canvas capture and CSV plus JSON report. It deliberately verifies zero
completed stages and marks full_playthrough_verified false. It is an
instrumentation diagnostic, not comparable full-game completion evidence.
A deterministic end-to-end bot, candidate/baseline identity binding, matching
browser context, and paired actual gameplay across seeds remain future work.
