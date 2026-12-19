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

## Bounded input-only stage playtester (route-sentinel-v1)

`tools/platform_playtester.js` is a deterministic QA-only script, not part of
normal play or offline game distribution. The test adapter copies a snapshot
of public simulation geometry and hero/boss state, sends actual left/right,
jump and dash keyboard events and advances the existing fixed-step update.
It never changes hero position, velocity, checkpoint, enemies, health,
terrain, or portal state. The policy aims at nearby platforms or the boss.
It is a privileged QA policy (geometry observations, not visual perception).

Each attempt begins at frame zero and ends at an actual portal completion,
5,000 simulated frames, 600 frames without meaningful progress, or eight
deaths, whichever applies first. An incomplete attempt is retained rather
than discarded. Inputs are released at exit. Invalid start/step is a test
error, not a playable-stage failure.

Local Node browser-runtime regression (same inline game runtime, simulated
DOM; not Chromium or human play):
- Forest 18484 / Strider: completed in 1,629 simulated frames, zero deaths.
- Ember 42 / Strider: completed in 1,518 simulated frames, zero deaths.
- Forest 42 / Strider: stuck in 1,533 simulated frames, retained as incomplete.
- Forest 18484 replay: identical result and CSV; forced ten-frame budget:
  incomplete.

The existing Chrome smoke now runs these three contexts separately with
actual Chromium keyboard events, fixed steps, evidence CSV/JSON and real
canvas images. A completed stage is not a completed campaign. A failed
heuristic attempt is not proof of an impossible level. For subsequent
candidate/baseline comparisons, pin policy version, exact source revision,
seed, theme, hero, movement profile, budgets and browser; do not compare
this policy against the controlled standing-jump probe. No external service,
private engine code, paid API, new package or workflow change is involved.

### Fresh-spawn Chrome scheduling repair

The first Chrome playtester run (GitHub Actions 50486328159) completed
forest/18484 in 1,629 simulated frames, but failed the next context because
the probe reported inconsistent evidence. No successful full matrix is
claimed. Loading a separate external QA script after startup allowed a
rendering opportunity before the probe began. The temporary QA page now
embeds the same policy and probe synchronously **inside the final gameplay
script**, immediately before its initial animation-frame scheduling. A
nonzero start frame is an explicit test error. The ordinary game HTML,
policy, physics, frame limits, portal conditions and evidence requirements
are unchanged. Regression checks enforce the injection position and
preservation of the original source; errors now identify the failing context
and diagnostic counters. The real browser workflow must confirm the repair.
