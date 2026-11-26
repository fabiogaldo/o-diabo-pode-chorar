# Technical Architecture & Engineering Rules — O Diabo Pode Chorar (v0.1)

## 1. Tech Stack

- **Build Tool & Language:** Vite + TypeScript (strict mode).
- **Game Engine:** Phaser 3 (Arcade/Custom 2.5D loop, `Scale.FIT` responsive canvas).
- **Unit Testing:** Vitest (`src/core/` logic).
- **Deployment:** Static SPA (Vercel / GitHub Pages).

## 2. Core Architectural Principles

### A. Strict Separation of Simulation (`src/core`) and Rendering (`src/game`)

- `src/core/` MUST be **100% pure TypeScript with zero imports from `phaser` or DOM APIs**.
- All combat math, 2.5D hitboxes (`x`, `groundY`, `zHeight`), combo state machines, input buffering, style rank decay, wave triggers, and enemy AI decision trees live in `src/core/`.
- `src/game/` (Phaser Scenes, Sprites, Virtual Joystick, Web Audio Synth) acts strictly as a visual/input shell that steps `src/core/` forward on every `update(time, delta)` tick.

### B. 2.5D Coordinate & Collision Model ("Beat 'em Up Z-Axis")

- Every entity tracks three coordinates:
  - `x`: Horizontal position along the stage.
  - `groundY`: Depth position on the walkable street floor (clamped between `minGroundY` and `maxGroundY`).
  - `z`: Vertical jump elevation (`z >= 0`, affected by `vz` and `gravity`).
- **Screen Projection:** `screenX = x`, `screenY = groundY - z`. Depth sorting (`setDepth`) is driven strictly by `groundY`.
- **Hitbox Overlap Rule:** An attack hits an entity if and only if:
  1. `abs(attacker.groundY - target.groundY) <= laneTolerance` (e.g., `24px`), AND
  2. `x` ranges overlap, AND
  3. `z` elevation ranges overlap.

### C. Asset-Swap Ready Registry (`src/game/assets/AssetManifest.ts`)

- Scenes never hardcode raw graphics primitives directly inside entity classes.
- `PreloadScene` generates procedural placeholder textures mapped to semantic keys (`lampiao_idle`, `lampiao_slash`, `volante_grunt`, `boss_coronel`, `bg_sertao_far`, `bg_sertao_street`), making future AI spritesheet replacement a single-file swap.

## 3. Directory Structure

```text
src/
├── core/
│   ├── types.ts              # Entities, Hitbox3D, InputState, StyleRank, WaveConfig
│   ├── math25d.ts            # 2.5D AABB collision & lane tolerance checks
│   ├── styleSystem.ts        # Style Rank (D->S) scoring, decay, and anti-spam rules
│   ├── combatEngine.ts       # Player FSM (combos, reload, dash i-frames, jump physics)
│   ├── enemyAI.ts            # Grunt, Ranged Trooper, and Coronel Tenório state machines
│   ├── stageManager.ts       # Wave lock zones, enemy spawning, and stage progression
│   └── __tests__/            # Vitest unit tests for combat, 2.5D hitboxes, and style rank
├── game/
│   ├── config.ts             # Phaser.GameConfig (responsive 960x540 base, Scale.FIT)
│   ├── assets/
│   │   └── AssetManifest.ts  # Semantic texture/audio keys & procedural texture generator
│   ├── audio/
│   │   └── SynthAudio.ts     # Zero-dependency Web Audio API SFX (slash, shotgun, hit, dash)
│   ├── input/
│   │   └── InputManager.ts   # Unified Keyboard + Mobile Virtual Joystick & Action Buttons
│   └── scenes/
│       ├── BootScene.ts      # Procedural asset generation & Title Screen
│       ├── StageScene.ts     # Main 2.5D gameplay loop, camera bounds, hit-stop, particles
│       └── HudScene.ts       # Parallel UI scene (HP bar, Boss HP, Style Rank, Touch UI)
└── main.ts                   # Entry point mounting Phaser game
```

## 4. Definition of Done (DoD)

```text
npm run typecheck passes with 0 errors.

npm test passes 100% of unit tests in src/core/.

npm run build produces a clean Vite bundle with 0 errors.
```
