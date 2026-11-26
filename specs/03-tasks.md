# Execution Plan & Tasks — O Diabo Pode Chorar (v0.1 MVP)

Execute tasks strictly in order. Verify `npm run typecheck`, `npm test`, and `npm run build` before moving to the next task.

## Task 1: Project Initialization & Tooling

- Initialize a clean Vite + TypeScript (strict) project in the root directory without overwriting `/specs`, `.agent`, `GEMINI.md`, `README.md`, or `LICENSE`.
- Install `phaser` and `vitest`.
- Configure `package.json` scripts: `"dev"`, `"build"`, `"typecheck": "tsc --noEmit"`, and `"test": "vitest run"`.
- **Acceptance Criteria:** Clean Vite build with a placeholder canvas.

## Task 2: Pure 2.5D Core Engine & Unit Tests (`src/core/`)

- Implement `types.ts`, `math25d.ts` (2.5D lane + X/Z AABB collision), `styleSystem.ts` (D->S rank, decay, weapon-switch bonus), `combatEngine.ts` (Lampião 3-hit Peixeira combo, Espingarda shot, jump Z-physics, dash i-frames), `enemyAI.ts` (Grunt, Ranged Trooper, Boss Coronel Tenório), and `stageManager.ts` (3 wave arenas + boss trigger).
- Enforce zero `phaser` or DOM imports inside `src/core/`.
- Write comprehensive unit tests in `src/core/__tests__/` covering 2.5D depth lane misses/hits, 3-hit combo progression, Style Rank D->S transitions, and Boss phase behavior.
- **Acceptance Criteria:** `npm test` and `npm run typecheck` pass 100%.

## Task 3: Procedural Assets, Synth Audio & Hybrid Input (`src/game/`)

- Implement `AssetManifest.ts` generating distinct Cangaço-themed procedural textures (Lampião with leather hat silhouette, Volantes, Coronel Tenório, desert parallax layers, ground shadows, slash arcs, bullet trails).
- Implement `SynthAudio.ts` using Web Audio API for procedural Peixeira slashes, Espingarda blasts, hits, dashes, and rank-up chimes.
- Implement `InputManager.ts` supporting both Desktop keyboard (`WASD`/Arrows + `J`/`K`/`Space`/`Shift`) and responsive Mobile Touch controls (left floating virtual joystick + 4 right-side arcade buttons, auto-enabled on touch devices plus a debug toggle).
- **Acceptance Criteria:** `npm run typecheck` passes with 0 errors.

## Task 4: Phaser Scenes, Game Feel & Full Stage Loop (`src/game/scenes/`)

- Implement `BootScene.ts` (Title screen: _"O Diabo Pode Chorar"_ + Start button), `StageScene.ts` (camera scrolling, wave lock barriers with "GO ->" prompt, hit-stop freeze frames, screen shake, floating damage/style popups), and `HudScene.ts` (Lampião HP, Style Rank badge `D..S`, Boss HP bar, Mobile touch overlay).
- Include Victory and Game Over overlays with instant restart.
- **Acceptance Criteria:** Full 5-minute stage playable end-to-end in desktop and mobile viewport emulation; `npm test`, `npm run typecheck`, and `npm run build` pass cleanly.
