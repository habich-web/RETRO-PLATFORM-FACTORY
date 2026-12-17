# Retro Platform Factory

An original, playable offline platform-game generator with procedurally generated worlds, hero archetypes, enemy encounters, biome mechanics and a three-world campaign. No web server or external runtime dependencies are necessary to play once the browser files have been downloaded.

## What's new in 0.12

Moving platforms now have a deterministic physics-transfer gate, not just
a geometry/bounds check. The simulator tests boarding from the ground and
jumping onward to the next ground platform while the platform continues its
sinusoidal motion and carries an existing rider. Every generated moving
platform is tied to its source ground-platform index for route validation.

CI exercises 900 seeded worlds across all three movement profiles and all
three biomes: 21,600 simulated transfers, sampled at four points in each
platform's motion cycle. Failed seeds and transfer directions are reported.
This is a physics regression gate, not proof of a complete campaign playthrough.

## What's new in 0.11

Each biome now has two seeded scenery layers. The forest has hanging vines,
the canyon has smoking furnaces and the peaks have spires. Drifting clouds
and a stepped solar or lunar glow move behind them. Terrain uses shaded
masonry, with grass, hot seams or ice along the edge.

Strider wears a moving scarf, Skybound has feathered wings and Bulwark
carries a shield. Facing, idle breathing, running, rising, falling and
dashing use the existing simulation state. Enemy wings and feet animate
independently of collision boxes. No external assets are needed.

## Previous features in 0.10

Three elevated bridges offer optional shortcuts over ground encounters.
Jump onto teal ledges. Cracked orange tiles shake before disappearing
for 2.5 seconds and later bridges give you less time. Land on the crystal
ledge for 10 points once per bridge. Hold Down or S, the touch arrow or
controller down to fall through the elevated route. Press M for the map.

Each stage checks pairwise jumping distances for the selected movement
profile without dash or double jump. This assumes free positioning on each
ledge and excludes hazards, moving objects, monsters and boss combat.
The check does not guarantee a completed campaign.

## Previous features in 0.9

**Four deterministic challenge contracts:** each procedural stage offers one
optional mission (collect 12 shards, find two sky relics, break two secret
caches, or stomp three roaming enemies). The active objective and its progress
are shown on the HUD. Completing the objective gives **12 bonus points once**;
it never locks the portal. Completed challenge counts carry through the
three-world campaign and survive checkpoint resume.

**Chain combat:** successive enemy stomps and Sentinel projectile parries
within 120 simulation frames build a combo from x1 to **x5**. Damage or a
long break resets the chain, while the best combo remains displayed.

**Distinct ambient weather:** rain in Verdant Ruins, upward-floating embers
in Ember Canyons and slow snowfall in Twilight Peaks. Every particle frame
is seeded and deterministic. Weather is graphical only and does not change
enemy difficulty, jumping physics or level reachability.

**Quieter GitHub workflow:** CI now runs for pull requests into \`main\`, pushes
to \`main\` and manual dispatch, not every intermediate development-branch
commit. This reduces unnecessary failure notifications without disabling
release-quality checks.

**Expanded automated tests:** a new 2,160-world challenge matrix, combo
limits, four completion rules, one-time scoring and themed particle bounds.
The existing simulated browser and actual Chrome render checks remain.

## Play 0.11

Download the current **platform-factory-browser-prototype** GitHub Actions artifact or its direct-release ZIP, extract both `index.html` and `generator.js` into the same folder and open `index.html` in a recent browser. The direct-release single-file HTML available from the release chat combines both scripts and needs no unzipping.

Choose **Movement** (Precision, Momentum or Explorer), **Hero** (Strider, Skybound or Bulwark), **World**, **Mode** (three-world campaign or single stage), and optional **Seed**. Different stage seeds recreate the same geometry for reproducible challenges.

### Three playable heroes — new in 0.8

| Hero | Class capability | Health | Dash |
| --- | --- | --- | --- |
| **Strider** | Agile ground explorer, long dash | 3 hearts | 13 simulation frames; 70-frame recovery |
| **Skybound** | **Double jump**: press jump a second time in the air | 3 hearts | 11 frames; 100-frame recovery |
| **Bulwark** | Tough armor, higher health maximum | **5 hearts** | 9 frames; 120-frame recovery |

Each class has original, visually distinct Canvas pixel-art, and its own traversal statistics. Movement profiles are a separate setting from hero classes. The selected hero follows you through all three campaign worlds and is preserved in campaign save data. Older v0.7 saves without a hero choice default to Strider when available in the same browser origin.

### Three optional hidden caches per generated world — new in 0.8

There are three deterministic **secret caches** on safe platforms, outside the main spike islands. **Dash through** a cache to break it and claim seven extra points; standing next to it does not open it. Opened caches are visibly changed and cannot be farmed repeatedly. They count toward the updated local score/secret tracker.

### Route map — new in 0.8

Press **M** or click **Map (M)** to display a map of the currently generated stage. It shows platform paths, your progress, checkpoints, spike hazards, unopened secret caches and the end boss. The map can be hidden again without pausing gameplay.

### Other controls

| Input | Action |
| --- | --- |
| A / D or ← / → | Run |
| Space / W / ↑ | Jump; press again in the air as Skybound |
| Shift / K | Dash and parry incoming guardian projectiles |
| M / Map button | Toggle stage navigation map |
| P / Pause button | Pause / resume |
| T | Restart current stage |
| N / Next world | Continue after defeating the stage boss |
| R / New run | Start a new procedural campaign or single stage |
| Resume saved campaign | Continue at the latest completed-world checkpoint |
| Touch buttons | Move / jump / dash |
| Standard gamepad A / B and stick/D-pad | Jump / dash and movement |

### Existing gameplay retained

- Three biomes, three distinct biome-specific Sentinel bosses with gravitational seed-pods, skimming cinder bolts and oscillating electric bolts.
- Three enemies (runner, hopper, glider), different dash and jump profiles, springs and moving platforms.
- Forest healing mushrooms, Ember timed vents and Twilight updraft columns, plus spike traps, shards, three optional relics and restorative hearts.
- Three-world campaign with procedural seeds, persistent world-to-world score and local campaign resume. Single-stage mode for quick practice.
- 60 Hz simulation, checkpoints, hit invulnerability, boss health, projectile parry and gold/silver/bronze medals.

## Automated quality gates

GitHub Actions runs every suite whenever code is pushed and packages an offline-playable prototype ZIP:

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
node tests/v08_heroes_secrets.test.cjs
node tests/v09_contracts_combo.test.cjs
node tests/v010_routes.test.cjs
python tests/chrome_smoke.py
```

The version 0.8 test suite covers **2,025 seeded profile/theme stages**, three hero abilities and their health caps, seed-consistent hidden caches and the entire previous campaign suite. The simulated browser runtime verifies hero selection, double jump, dash and caches, map controls, stage transitions and stored campaign hero choice. The actual headless Chrome smoke launches all three biome/hero combinations and captures three PNG screenshots for repeatable visual evidence.

**Verification limits:** screenshot capture validates browser launch, not full campaign completion or a human inspection of every animation. Do not equate scripted checks with an expert visual review or an actual completed playthrough.

## Project scope

This is a growing original 2D game-generation prototype; it is **not yet** the finished generalized game factory. Subsequent major releases should prioritize larger procedural mechanics libraries, animation systems, character evolution and proper automated browser-playthrough evidence. Reuse only independently authored or appropriately licensed characters, assets, maps, music and sound. No telemetry or online account is required for playing offline.
