# Game Design & Product Requirements Document (GDD/PRD) — O Diabo Pode Chorar (v0.1 MVP)

## 1. Vision & Concept

**O Diabo Pode Chorar** is a 2.5D side-scrolling Beat 'em Up + Stylish Hack-and-Slash browser game inspired by _Final Fight_ (stage progression and depth plane) and _Devil May Cry_ (weapon switching, rhythmic melee-to-ranged combos, and real-time Style Ranking). Set in the historical Brazilian _Cangaço_ era, the player controls **Lampião**, wielding a **Peixeira** (traditional fighting knife/machete) and an **Espingarda** (lever-action/double-barrel shotgun) against waves of _Volantes_ (state militia) and a final stage boss.

## 2. MVP Scope (5-Minute Vertical Slice)

- **Playable Character:** Lampião.
- **Stage Structure (Stage 1 — "Sertão em Chamas"):** Linear 2.5D scrolling street/canyon (~3,200px wide) divided into 3 locked combat arenas ("GO ->" indicator between waves) culminating in a Boss arena.
- **Target Playtime:** ~4 to 5 minutes per full run.
- **Win / Lose Conditions:**
  - **Victory:** Defeat the Stage Boss (_Coronel Tenório_). Displays final score, highest Style Rank achieved, and a "Play Again" CTA.
  - **Defeat:** Player HP reaches 0. Displays "Game Over" overlay with instant restart.

## 3. Core Combat & Style Mechanics

### A. Weapons & Moveset

1. **Peixeira (Melee — Primary):**
   - **3-Hit Ground Combo (`Light -> Light -> Heavy Finisher`):** Fast horizontal slashes ending in a wide knockback sweep with a 45ms hit-stop frame and screen shake.
   - **Air Slash:** Mid-air diagonal cut when jumping.
2. **Espingarda (Ranged — Secondary):**
   - **Quick Shot:** Fires a fast projectile/pellet burst across the X-axis (small cooldown/reload rhythm). Deals low raw damage, high stagger, and **freezes Style Rank decay** while extending air-juggle time.
3. **Mobility:**
   - **8-Directional Movement (X + Ground Y depth plane).**
   - **Jump (`Z-axis`):** Vertical leap with ground shadow tracking.
   - **Cangaceiro Dash (Dodge):** Short burst of horizontal speed with brief invulnerability frames (i-frames) and dust trail particles.

### B. Real-Time Style Rank Meter (`D -> C -> B -> A -> S`)

- Displayed prominently in the top-right HUD with thematic labels:
  - **D:** _Desejado_ (Wanted)
  - **C:** _Cabra da Peste_ (Tough Guy)
  - **B:** _Bandoleiro_ (Outlaw)
  - **A:** _Arretado_ (Badass)
  - **S:** _Senhor do Sertão_ (Lord of the Backlands)
- **Rules:**
  - Alternating between **Peixeira** and **Espingarda** grants bonus style points.
  - Repeating the exact same move consecutively yields diminishing style returns.
  - Taking damage drops the Style Rank by 1 tier.
  - Style gauge decays passively if no hits land within 3.5 seconds.

## 4. Enemies (MVP Roster)

1. **Soldado Volante (Melee Grunt):** Approaches on the same Ground Y lane and telegraphs a bayonet/baton strike. Low HP.
2. **Atirador Volante (Ranged Trooper):** Keeps horizontal distance, aligns Ground Y with Lampião, flashes a telegraph line for 0.6s, and fires a rifle shot. Low HP, high priority.
3. **Boss — Coronel Tenório:** High HP (10x grunt HP) with visible boss health bar at the bottom of the screen. Alternates between a charging saber rush, a 3-shot revolver spread, and a stomp shockwave.

## 5. Controls & Platform Support (Desktop + Mobile)

- **Desktop Keyboard:**
  - `WASD` or `Arrow Keys`: Move (X and Ground Y)
  - `J` or `Z`: Peixeira Attack (Melee)
  - `K` or `X`: Espingarda Shot (Ranged)
  - `Space`: Jump
  - `Shift` or `L`: Dash / Dodge
- **Mobile Touch (Auto-detected on touch devices + toggleable HUD preview on desktop):**
  - **Left Thumb Zone:** Floating dynamic virtual joystick for 8-way movement.
  - **Right Thumb Zone:** 4 ergonomic arcade buttons (`Peixeira` large primary, `Espingarda`, `Jump`, `Dash`).

## 6. Visual & Audio Strategy (AI-Ready Decoupled Pipeline)

- **Phase 1 (MVP v0.1 — Procedural / Placeholder Art & Synth Audio):** All entities render using crisp procedural textures/geometric silhouettes generated in Phaser (`BootScene`) with distinct color-coded states, ground shadows, hit-flash shaders/tints, and Web Audio API synthesized retro SFX (no external binary files required to run).
- **Phase 2 (v0.2 — AI-Generated Art & Sound):** Swap `BootScene` texture keys for AI-generated _Cangaço_ spritesheets (PixelLab / Scenario) and parallax desert/town layers without modifying `src/core/`.
