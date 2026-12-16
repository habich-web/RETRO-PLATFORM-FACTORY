# Retro Platform Factory

An original procedural 2D platform-game generator with independent characters, 8/16-bit-inspired visuals, three gameplay profiles and three world themes. Fully offline after downloading `index.html` and `generator.js`; no external runtime dependencies.

## Play prototype 0.5

1. Download the source ZIP from this repository's main branch or the **platform-factory-browser-prototype** artifact from a successful GitHub Actions run.
2. Extract **both** `index.html` and `generator.js` into one directory and open `index.html` in a modern desktop browser.
3. Choose Precision, Momentum or Explorer movement, and Verdant Ruins, Ember Canyons or Twilight Peaks.
4. Choose **New stage** for another procedurally generated world. To replay a specific world, input its seed and use **Play seed**.

### Controls

| Key / control | Action |
| --- | --- |
| A / D or ← / → | Move |
| Space / W / ↑ | Jump (includes coyote time / jump buffering) |
| P or Pause button | Pause/resume; losing focus auto-pauses |
| T | Retry the same seed from the start |
| R or New stage | Generate a fresh world |
| Touch buttons | Move / jump on coarse-pointer mobile devices |

### Added in 0.5

- **Three enemy archetypes** with distinctive deterministic movement and different pixel silhouettes: floor runners, leaping hoppers, and airborne gliders. Stomp to defeat them; side impacts damage the player.
- **Biome-specific playable mechanics**, three devices per world:
  - Verdant Ruins: bounce on giant **healing mushrooms**, the first activation restoring one heart (up to three).
  - Ember Canyons: time your traversal of **pulsing heat vents** with 68-frame active and 82-frame safe intervals.
  - Twilight Peaks: use **updraft columns** to float upward and change your jump trajectory.
- **Sentinel guardian encounter** at the end of every level. The final portal remains sealed until the original three-hit Sentinel is stomped three times, with a recovery interval between hits. The guardian has a health bar.
- **Three-heart health system**: enemy collisions, spikes and active vents remove one heart; brief invulnerability prevents duplicate damage. Losing all hearts or falling into the abyss returns you to your latest checkpoint with restored health.
- Dedicated creature artwork drawn entirely by Canvas primitives, animated world devices, a changing portal and an extended health/boss HUD.
- Deterministic generation validation, including a new test that creates **1,350 distinct seeded profile/theme stages** and verifies enemy motion, mechanic bounds and a killable Sentinel, alongside a simulated browser runtime smoke test.

### Retained from 0.4

- Sixteen procedurally generated platform sections with safe gaps and height changes, moving platforms and spring pads.
- Five spike islands, three optional purple sky relics, shards, collectible score and checkpoint flags.
- Touch controls, seed replay, local best times, pause, scrolling, parallax scenery and particle effects.
- Fixed 60Hz physics timestep for comparable movement speed on higher refresh rate displays.

## Automated tests

GitHub Actions runs every check on pushes and pull requests and packages the browser prototype.

```sh
python -m unittest discover -s tests -v
node tests/generator.test.cjs
node tests/moving_platforms.test.js
node tests/checkpoints.test.cjs
node tests/v04_gameplay.test.cjs
node tests/browser_runtime.test.cjs
node tests/v05_biomes_boss.test.cjs
```

The Node DOM/canvas gameplay test is a **mock**. CI also runs `python tests/chrome_smoke.py`, which opens the real offline entrypoint in installed headless Chrome, verifies that JavaScript initialized the gameplay status, and captures `browser-evidence/platform-v05.png`. Download the separate **platform-factory-browser-visual-evidence** artifact from a successful GitHub Actions run to inspect that screenshot. Chrome launch and a PNG capture are verified, but a full human visual review and complete real-browser playthrough are **not** yet verified.

## Project scope and originality

This is a playable experimental browser prototype, **not yet** the finished generalized platform-game factory. Priorities: actual-browser automated smoke/screenshots, more meaningful enemy AI, interactive boss attack patterns, original animated sprites and a convenient Windows launcher. Original art, audio, game maps, names and character designs only; no unlicensed materials or directly copied branded games. Best times are stored locally in the user's browser; no telemetry is transmitted.
