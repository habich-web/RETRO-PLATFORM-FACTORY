# Retro Platform Factory

An original, playable offline platform-game generator with procedurally generated worlds, hero archetypes, enemy encounters, biome mechanics and a three-world campaign. No web server or external runtime dependencies are necessary to play once the browser files have been downloaded.

## Play 0.8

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
python tests/chrome_smoke.py
```

The version 0.8 test suite covers **2,025 seeded profile/theme stages**, three hero abilities and their health caps, seed-consistent hidden caches and the entire previous campaign suite. The simulated browser runtime verifies hero selection, double jump, dash and caches, map controls, stage transitions and stored campaign hero choice. The actual headless Chrome smoke launches all three biome/hero combinations and captures three PNG screenshots for repeatable visual evidence.

**Verification limits:** screenshot capture validates browser launch, not full campaign completion or a human inspection of every animation. Do not equate scripted checks with an expert visual review or an actual completed playthrough.

## Project scope

This is a growing original 2D game-generation prototype; it is **not yet** the finished generalized game factory. Subsequent major releases should prioritize larger procedural mechanics libraries, animation systems, character evolution and proper automated browser-playthrough evidence. Reuse only independently authored or appropriately licensed characters, assets, maps, music and sound. No telemetry or online account is required for playing offline.
