# Retro Platform Factory

An original 2D retro-platform-game generator, inspired by the *craft* of 8/16-bit platform games without copying their characters, levels, art, audio or brands.

## Play prototype 0.3

Download the repository and open [index.html](index.html) in a modern desktop browser (keep generator.js in the same folder). Select one of three movement profiles and three world themes, or click Generate new stage. Use **A/D or arrow keys** to move, **Space/W/Up** to jump, and **R** to generate a fresh level. Collect amber shards, activate checkpoint flags, avoid roaming creatures, and reach the violet portal. After a collision or fall you return to your latest checkpoint, not the beginning.

## Implemented in 0.3

- Seeded, deterministic platform generator in generator.js with conservative gap/height bounds.
- Three distinct movement profiles: precision, momentum, explorer.
- Three original palettes: Verdant Ruins, Ember Canyons, Twilight Peaks.
- Spring platforms, wandering enemies, crystals, finish portal and retry loop.
- Deterministic checkpoints every four ground platforms, with safe respawn, retries HUD and checkpoint progression tests.
- Node.js regression tests covering the 3×3 profile/theme matrix and generator invariants.

## Roadmap

- Seeded procedural stages, distinct themes, moving platforms, enemies, collectibles and bosses.
- Original characters and assets with documented provenance.
- Automated checks for generation invariants, level reachability and basic browser smoke tests.
- 2D-first renderer with future 2.5D support kept optional.

## IP and licensing

Do not import copyrighted sprites, music, trademarks, game maps, or recognizable character designs from existing franchises. Use original art/audio or clearly licensed material with provenance records. Automated similarity checks can flag concerns but do not guarantee legal clearance.

This is a playable browser prototype, not yet a finished multi-game factory. No autonomous AI agents are running in the repository.
