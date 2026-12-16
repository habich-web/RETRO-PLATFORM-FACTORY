# Retro Platform Factory

An original procedural 2D platform-game generator, with 8/16-bit-style visuals, independent characters, handcrafted rules and **no external runtime dependencies**.

## Play prototype 0.4

1. Download this branch as a ZIP and extract it, or download the **platform-factory-browser-prototype** artifact from a successful GitHub Actions run.
2. Keep `index.html` and `generator.js` in the same folder and double-click `index.html` in a modern browser.
3. Pick one of three movement profiles (Precision / Momentum / Explorer) and three worlds (Verdant Ruins / Ember Canyons / Twilight Peaks).
4. Select **New stage** for a fresh procedural seed, or enter a uint32 seed and choose **Play seed** to reproduce a particular layout.

### Controls

| Input | Action |
| --- | --- |
| A / D or ← / → | Move |
| Space / W / ↑ | Jump (includes coyote time / input buffer) |
| P or Pause button | Pause/resume; pauses automatically when the tab loses focus |
| T | Retry the same seed from the start |
| R or New stage | Generate a different stage |
| Onscreen left/right/jump buttons | Touch controls on coarse-pointer mobile devices |

### Added in 0.4

- **Five deterministic spike islands** per generated level; placed on enemy-free platforms with checkpoint and gap safety checks.
- **Three optional sky relics** per level (+5 score each), with animated purple visuals, one-shot collection logic and seeded placement.
- Reproducible **seed entry**, same-seed retry, improved status messages, progress meter, time trial and browser-local personal best for each seed/profile/theme.
- **Fixed 60 Hz simulation timestep**: gameplay should run at comparable speed on 60/120 Hz displays, with a frame-catchup limit to avoid runaway updates.
- **Touch controls**, pause/resume, auto-pause on focus loss, and clearer HUD.
- Layered parallax scenery, generated ruins, effects for collectibles, stomps, checkpoints and respawns, and a brighter goal portal.
- Node.js module regression tests for 900 deterministic stages, hazards, relics, checkpoint safety, and a simulated DOM/canvas smoke test for gameplay controls, persistence and high refresh rates.

### Already implemented from 0.3

- 16 grounded platform sections per stage with bounded gaps and height changes; moving platforms, spring jumps, shards and patrol enemies.
- Coyote-time and jump-buffering, stomps versus side collisions, capped enemy patrols, flags and safe checkpoint respawn.
- Generator invariants and test coverage across all nine profile/theme combinations.

## Run tests (developers)

```sh
python -m unittest discover -s tests -v
node tests/generator.test.cjs
node tests/moving_platforms.test.js
node tests/checkpoints.test.cjs
node tests/v04_gameplay.test.cjs
node tests/browser_runtime.test.cjs
```

All test commands are run automatically in GitHub Actions when the branch changes. The Node browser test uses a mock DOM/canvas; it is **not** evidence of visual quality in a physical desktop browser. Manual gameplay remains useful for final validation.

## Scope and next objectives

This is a **playable browser prototype**, not yet a complete cross-game factory. Priorities include automated actual-browser visual smoke, biome-specific gameplay mechanics, platform enemies, bosses, more distinct original sprite art, and a packaged Windows launcher. The optional best-time feature uses local browser storage only; it is not uploaded.

All character, audio, level, sprite and brand designs must remain original or appropriately licensed. Automated similarity checks do not replace manual IP review.
