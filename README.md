# Retro Platform Factory

An original, offline playable 2D platform game generator with procedural stages, three movement physics modes, three world biomes, original Canvas pixel-art, enemies, powerups, checkpoints and theme-specific boss battles. It is still a prototype, not yet a full generalized game factory.

## Play version 0.7

Download the latest successful `platform-factory-browser-prototype` artifact or the provided direct-release ZIP, extract both `index.html` and `generator.js`, and double-click `index.html`. The game runs offline in a modern desktop browser with no installation or server.

**New: 3-World Campaign** is the default mode. Select a starting world, physics profile and optional numerical seed. Each completed world leads to the next biome, with a different stage seed, enemies, layout, hazards and a distinctive Sentinel variant. You visit all three worlds once in a rotation; complete all three bosses to clear the campaign. **Single Stage** mode remains available for quick play and speedruns.

### Controls

| Key / controller | Action |
| --- | --- |
| A / D or left/right arrow | Move |
| Space / W / up arrow | Jump (includes input buffering and coyote time) |
| Shift / K | Dash and parry enemy energy projectiles |
| P | Pause or resume |
| T | Retry **current world** without losing earlier campaign clears |
| N or **Next world** button | After defeating the guardian, continue to the next campaign world |
| R or **New run** button | Start a new procedurally generated campaign |
| **Resume saved campaign** | Resume from your most recent completed-world checkpoint, if any |
| Touch buttons | Move / jump / dash on touchscreen devices |
| Gamepad left stick or D-pad | Move |
| Gamepad A / B | Jump / dash |

### New in 0.7

- **Full three-stage campaign loop**: the chosen starting world determines the rotation through Verdant Ruins, Ember Canyons and Twilight Peaks, all with deterministic stage seeds. Completion unlocks **Next world** (N); finishing the third ends the campaign.
- **Cumulative campaign statistics**: shards, sky relics, retries and time across all three levels appear in the HUD and end-of-world summary.
- **Safe local campaign checkpoints**: after completing world 1 or 2, the seed, mode, movement profile, aggregated performance and health carry-over are stored in browser localStorage. Resume later with one click. The data remains on your computer, not uploaded.
- **Three visually and mechanically distinct Sentinel variants**:
  - Verdant Ruins: **Forest Sentinel**, fires gravity-affected arcing seed pods.
  - Ember Canyons: **Cinder Sentinel**, fires faster, lower horizontal flame shots.
  - Twilight Peaks: **Storm Sentinel**, fires vertically oscillating electric bolts.
- **Boss-specific styling**: new palettes and distinct horns/head details for each Guardian, plus matching projectile effects.
- **Choice of play mode**: Single Stage retains original version 0.6 style; the new Campaign mode is a longer goal with persistent chapter checkpoints.
- **Regression coverage**: at least **5,400 generated campaign worlds** (200 base seeds × 9 start-theme/profile combinations × 3 stages) for unique seeds, biome rotation, consistency, boss projectile trajectories, and checkpoint logic. Node simulated DOM tests exercise UI stage transitions, retry, single-stage mode and browser-local save restoration.
- **Actual-browser evidence**: GitHub Actions starts the game in headless Chrome and captures a screenshot, alongside the full Node gameplay checks.

### Existing features retained

Sixteen procedurally generated grounded platform segments per world, moving platforms, spring pads, three enemy archetypes, spikes, three optional relics, collectible hearts, themed interactive hazards, dash/parry, three-health system, checkpoints, three-hit Sentinel boss, medals, and touch/gamepad controls.

## Automated checks

The GitHub workflow runs on pushes and pull requests:

```sh
python -m unittest discover -s tests -v
node tests/generator.test.cjs
node tests/moving_platforms.test.js
node tests/checkpoints.test.cjs
node tests/v04_gameplay.test.cjs
node tests/browser_runtime.test.cjs
node tests/v05_biomes_boss.test.cjs
node tests/v06_dash_boss.test.cjs
node tests/v07_campaign.test.cjs
python tests/chrome_smoke.py
```

The Chrome smoke test proves browser initialization and screenshot generation; it does **not** prove an entire campaign was completed in a real browser or that visual assets passed expert QA. Simulated Node gameplay tests are more thorough functionally but also do not replace human visual review.

## Originality and future milestones

Only use original or appropriately licensed characters, sprites, levels, sounds and game mechanics. No direct copying of named games or recognizable franchise assets. Future milestones: original character/enemy animation sheets, more distinct bosses, multiple playable character classes, improved accessibility, automatic real-browser full-stage interaction tests and convenient local Windows distribution.
