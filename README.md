# Retro Platform Factory

An original, playable offline platform-game generator with procedurally generated worlds, hero archetypes, enemy encounters, biome mechanics and a three-world campaign. No web server or external runtime dependencies are necessary to play once the browser files have been downloaded.

## Development integration
The browser uses a fixed 60 Hz simulation with bounded catch-up. Stage completion
requires touching the opened portal, not simply passing its horizontal position.
The test workflow includes per-profile simulated reachability and a real-browser
smoke run for all three biomes.

## What's new in 0.9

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

## Play 0.9

**[Play online on GitHub Pages](https://habich-web.github.io/RETRO-PLATFORM-FACTORY/)** — open the published game directly in a modern browser, without downloading or installing anything. Use **New run** to generate another world. If online play is unavailable or you prefer offline play, download the verified browser artifact using the instructions below.

Download the current **platform-factory-browser-prototype** GitHub Actions artifact or its direct-release ZIP, extract both `index.html` and `generator.js` into the same folder and open `index.html` in a recent browser. The direct-release single-file HTML available from the release chat combines both scripts and needs no unzipping.

Choose **Movement** (Precision, Momentum or Explorer), **Hero** (Strider, Skybound or Bulwark), **World**, **Mode** (three-world campaign or single stage), and optional **Seed**. Different stage seeds recreate the same geometry for reproducible challenges.

### Three playable heroes — new in 0.8

| Hero | Class capability | Health | Dash |
| --- | --- | --- | --- |
| **Strider** | Agile ground explorer, long dash | 3 hearts | 13 simulation frames; 70-frame recovery |
| **Skybound** | **Double jump**: press jump a second time in the air | 3 hearts | 11 frames; 100-frame recovery |
| **Bulwark** | Tough armor, higher health maximum | **5 hearts** | 9 frames; 120-frame recovery |

Each class has original, visually distinct Canvas pixel-art, and its own traversal statistics. Movement profiles are a separate setting from hero classes. The selected hero follows you through all three campaign worlds and is preserved in campaign save data. Older v0.7 saves without a hero choice default to Strider when available in the same browser origin. Campaign checkpoints now have a versioned schema; valid unversioned saves are read with legacy defaults. Malformed or unknown future checkpoints are rejected without replacing the active run or overwriting the saved data.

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

### Adaptive camera and narrow-screen layout

The camera smoothly anticipates horizontal movement in either direction and stays within the level bounds. Respawning immediately re-centres the view at the checkpoint. The browser's reduced-motion preference disables velocity-based anticipation. The canvas preserves its 16:9 logical playfield, and the Classic and Modern touch layouts fit narrow portrait screens without horizontal overflow. Switching touch schemes cancels held touch pointers while retaining keyboard input, floating joystick visuals track the original touch anchor, and cancelled swipes do not trigger a queued dash.

### Physics-aware generation safety

Every generated stage now runs the mandatory ground-route jump simulation before it can be played. Invalid or unreachable routes are reported with the original seed rather than silently replaced. Moving-platform QA uses the first crossed real surface (ground, moving platforms and active sky ledges) and can select the dash duration of each hero archetype. These checks cover geometric traversal, not complete combat or optional reward collection.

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
python tests/chrome_smoke.py
```

The version 0.8 test suite covers **2,025 seeded profile/theme stages**, three hero abilities and their health caps, seed-consistent hidden caches and the entire previous campaign suite. The simulated browser runtime verifies hero selection, double jump, dash and caches, map controls, stage transitions and stored campaign hero choice. The actual headless Chrome smoke launches all three biome/hero combinations and captures three PNG screenshots for repeatable visual evidence.

**Verification limits:** screenshot capture validates browser launch, not full campaign completion or a human inspection of every animation. Do not equate scripted checks with an expert visual review or an actual completed playthrough.

## Project scope

This is a growing original 2D game-generation prototype; it is **not yet** the finished generalized game factory. Subsequent major releases should prioritize larger procedural mechanics libraries, animation systems, character evolution and proper automated browser-playthrough evidence. Reuse only independently authored or appropriately licensed characters, assets, maps, music and sound. No telemetry or online account is required for playing offline.

## Windows offline play
Download the `platform-factory-browser-prototype` artifact from the latest successful main-branch Platform prototype checks run. Extract it and open `PLAY_GAME.html`. CI regenerates this standalone file from the current source; the checked-in snapshot may be older. No separate JavaScript file is required.

### Seeded procedural hero motion

Each stage seed and hero class now generates a reproducible animation recipe independent of the level RNG. Strider has rapid cloth/scarf motion, Skybound animated wings, and Bulwark slower armored strides. The fixed simulation supports idle, run, rising/falling, landing, dash and hurt poses; facing mirrors the sprite, footsteps use actual travel, and respawn resets animation motion. The original 28×42 collision box and all movement/combat values are unchanged. The Chrome smoke captures a labeled pose gallery separately from gameplay screenshots.

### Enemy silhouettes and animation (issue #79)
Runner patrol gait follows locomotion; hoppers compress near ground contact and gliders flap in seeded phase. Each archetype has a distinct silhouette, directional visor and mirrored pose. Rendering does not change hitboxes, enemy physics or combat. The runtime regression compares geometry without color and verifies deterministic animation, mirrored poses and defeated-enemy visibility.

### Procedural boss appearance (issue #120)
Original forest, ember and twilight silhouettes are selected deterministically from the level seed without consuming gameplay RNG. Patrol, wind-up, release, hurt and visible damage are derived from the actual enemy state and projectile timing. Arena dimensions, hitboxes, attack frequency and difficulty remain unchanged. The new gallery tests 12 boss poses; this is the visual first slice, not full boss/arena generation.
