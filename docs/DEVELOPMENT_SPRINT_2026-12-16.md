# Platform gameplay workstream

Scope: extend version 0.2 without breaking seeded determinism.

1. Implement moving platforms with deterministic trajectories and collision handling.
2. Improve enemy behaviors with predictable state transitions and fair collision boundaries.
3. Add reachability checks for generated levels across all 3 movement profiles and 3 themes, including varied seeds.
4. Expand Node regression tests and browser smoke checks; document failed seeds for reproduction.
5. Require all tests passing before merge. Preserve original art and IP policy.

Agent roles: 2D engine/physics, procedural level generation, gameplay/exports/testing.

## 20:31 development round
- Baseline 61b1ff5: GitHub Actions run 49882934416 success; no open issues.
- Shared moving-platform rider integration and one-way landing selection; initial phase and reset frame deterministic; portal follows final platform elevation.
- Added regression coverage for 1000 rider frames, airborne behavior and overlapping landing surfaces.
- New CI not yet verified at commit time. Next: check CI, then add profile-aware simulated reachability and browser gameplay coverage.
- Code, test and review performed sequentially; no independent agents claimed.

## 2026-12-17 — Dynamic Platform Physics (0.12)
- Added deterministic physics simulation for boarding each moving platform from its ground route and jumping onward to the next ground platform.
- Simulation advances the actual sinusoidal platform phase every fixed frame and reuses production rider-carry, jump-assist, acceleration/drag, gravity and one-way landing helpers.
- Added moving-platform-to-ground route indices to generated data, preserving existing random streams and seed geometry.
- Added CI matrix: 900 seeds × 3 movement profiles × 3 biomes × 3 moving platforms × 4 motion phases × 2 transfer directions = 21,600 transfer attempts.
- Negative cases cover invalid profiles, malformed phase inputs and displaced landing geometry. Deterministic replay is checked.
- CI status at handoff: pending. Browser playthrough and full campaign completion remain unverified. Main is not modified; work remains on the existing development PR branch.
- Next: use the same simulator to test moving-platform rider dismount/reboard while the player has horizontal momentum, and add an actual browser input smoke test for boarding, reversing and exiting a platform.

## CI verification — 2026-12-17
- First physics run found that some long elevated exits exceeded the jump-only horizontal window. The gate now models the actual universal dash impulse for exits, preserves dash direction, starts from a reachable edge when platforms do not overlap, and tracks moving ledges at their centre while boarding.
- Final GitHub Actions run [49997746637](https://github.com/habich-web/RETRO-PLATFORM-FACTORY/actions/runs/49997746637) completed successfully.
- PASS: all existing Python and Node regression suites; PASS: 900 stages / 21,600 moving-platform transfers (boarding without dash, exiting with the production 13-frame dash impulse) across 3 profiles, 3 biomes and 4 platform phases; PASS: actual headless Chrome startup and three biome screenshots.
- Artifact outputs: `platform-factory-browser-prototype` and `platform-factory-browser-visual-evidence`. The latter confirms browser startup/rendering, not a full manual campaign playthrough.
- The one-commit push trigger was temporary for verification and is being removed again to keep notifications quiet; normal PR-to-main and main workflows remain.
