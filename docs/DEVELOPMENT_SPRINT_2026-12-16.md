# Platform gameplay workstream

Scope: extend version 0.2 without breaking seeded determinism.

1. Implement moving platforms with deterministic trajectories and collision handling.
2. Improve enemy behaviors with predictable state transitions and fair collision boundaries.
3. Add reachability checks for generated levels across all 3 movement profiles and 3 themes, including varied seeds.
4. Expand Node regression tests and browser smoke checks; document failed seeds for reproduction.
5. Require all tests passing before merge. Preserve original art and IP policy.

Agent roles: 2D engine/physics, procedural level generation, gameplay/exports/testing.
