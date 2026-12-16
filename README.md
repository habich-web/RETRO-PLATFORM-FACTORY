# Retro Platform Factory

Original, standalone browser-based 2D platform game generator with procedural levels, themes, three movement profiles, original pixel-style characters and no external runtime dependencies.

## Play prototype 0.6

**Easy offline launch:** download the `platform-factory-browser-prototype` artifact from a successful GitHub Actions run (or download a direct ZIP/standalone HTML prepared from this build), extract it, and double-click `index.html`. Keep `generator.js` in the same folder as `index.html`.

Choose Precision, Momentum or Explorer movement and one of three themed worlds; generate a new stage or enter a world seed to replay the same layout.

### Controls

| Key / controller | Action |
| --- | --- |
| A / D or left/right arrow | Move |
| Space / W / up arrow | Jump (buffered, with coyote time) |
| **Shift / K** or onscreen DASH | **Dash**, a short horizontal burst with cooldown; destroy/parry energy bolts while dashing |
| **Standard gamepad left stick or D-pad** | Move |
| **Gamepad A** | Jump |
| **Gamepad B or right shoulder** | Dash |
| P | Pause / resume |
| T | Replay the current seed |
| R | Generate another seed |

Touch buttons (left, right, jump and dash) are available on touch devices. The game auto-pauses if the tab loses focus.

### New in 0.6

- **Active Sentinel boss combat:** the final guardian charges and fires visible energy projectiles toward the player within its arena. A 30-frame wind-up gives an advance warning. Firing rate increases as its health drops. Shots expire outside the arena; defeating the guardian clears them.
- **Player dash** with a cooldown. Dash across short distances, avoid attacks, and parry incoming energy shots for bonus score. Both keyboard and touch control the same dash state; standard browser gamepads are supported when connected.
- **Two recovery hearts** in each stage. Hearts are only consumed when health is missing, restoring up to three hearts; this supports more forgiving multi-phase boss attempts.
- **Victory medals**: Gold for a no-death, all-relic run within 90 seconds; Silver for one or more relics with at most two retries; Bronze otherwise. Timing is based on the fixed 60 Hz simulation.
- **More responsive visuals**: energy-bolt warning, animated projectiles, dash afterimages, floating heart pickups and medal on the victory screen.
- **Expanded tests**: a new 1,980-stage seeded generation matrix plus tests for dash, heart recovery, boss projectile timing/culling and medal rules. Existing generator and simulated browser tests remain; GitHub also runs real headless Chrome startup and captures a screenshot.

### Retained gameplay

- Three enemy types (runner, hopper and glider), stomps, invulnerability after damage and checkpoint respawn.
- Verdant Ruins healing bounce mushrooms, Ember Canyons timed heat vents, Twilight Peaks lifting updrafts.
- Three-heart health, Sentinel end boss with three stomps needed, portal unlocked only after victory.
- Sixteen connected procedural platforms, moving platforms, spring pads, spikes, shards and rare relics.
- 60 Hz fixed simulation, seeds, local best times, three movement profiles, touch controls and pause.

## Automated checks

The GitHub workflow executes these commands on every push and pull request:

```sh
python -m unittest discover -s tests -v
node tests/generator.test.cjs
node tests/moving_platforms.test.js
node tests/checkpoints.test.cjs
node tests/v04_gameplay.test.cjs
node tests/browser_runtime.test.cjs
node tests/v05_biomes_boss.test.cjs
node tests/v06_dash_boss.test.cjs
python tests/chrome_smoke.py
```

The Chrome smoke test verifies that the page initializes in a real browser and produces screenshot evidence, **not** that a complete level has been played or that every visual detail is good. The JavaScript gameplay tests run in a simulated DOM/canvas and are not a substitute for a full visual/playthrough test.

## Scope and next milestones

This is a working original platform-game **prototype**, not yet a complete generalized game factory. Next priorities include a longer campaign/level sequence, richer unique pixel-sprite animation, boss variations by theme and automatic full playthrough testing. No copyrighted character likenesses, franchise maps, unlicensed sprites or music may be imported.

The game works offline. Personal bests are saved in local browser storage when available; there is no telemetry.
