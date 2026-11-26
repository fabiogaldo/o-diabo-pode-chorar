# Agent Rules — O Diabo Pode Chorar (Spec-Driven Development)

1. **Source of Truth:** Read `/specs/01-game-design-prd.md`, `/specs/02-tech-architecture.md`, and `/specs/03-tasks.md` before writing any code.
2. **Architecture Boundary:** `src/core/` must remain 100% pure TypeScript with zero `phaser` or browser DOM imports.
3. **2.5D Beat 'em Up Rule:** Never use flat 2D Arcade collisions for combat. Always route hit detection through `src/core/math25d.ts` using `x`, `groundY` lane tolerance, and `z` height.
4. **Asset Decoupling:** Generate all v0.1 visuals and sounds procedurally via `AssetManifest.ts` and `SynthAudio.ts` so the game runs immediately with zero external asset files, while keeping texture keys ready for future AI spritesheets.
5. **Workflow:** Execute one task at a time from `specs/03-tasks.md`, validate all Acceptance Criteria, and report completion before starting the next task.
