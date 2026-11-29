import { describe, expect, it } from 'vitest';
import { createPlayerState, stepPlayerCombat } from '../combatEngine';
import { applyDamageToEnemy, createEnemy, stepEnemyAI } from '../enemyAI';
import { checkBody3DOverlap } from '../math25d';
import { InputState } from '../types';
import { createWaveManagerState, stepWaveManager, VOLANTE_ENCOUNTER_WAVES } from '../waveManager';

const idleInput: InputState = {
  moveX: 0,
  moveY: 0,
  meleeJustPressed: false,
  rangedJustPressed: false,
  jumpJustPressed: false,
  dashJustPressed: false,
};

describe('VolanteAI & WaveManager', () => {
  it('Melee Volante pursues across X and groundY, telegraphs wind-up, attacks, and cools down', () => {
    const player = createPlayerState(200, 400);
    const grunt = createEnemy('m1', 'volante_grunt', 360, 450);
    grunt.attackCooldownMs = 0;

    // Pursues player on both X and groundY
    stepEnemyAI(grunt, player, 100);
    expect(grunt.aiState).toBe('chase');
    expect(grunt.x).toBeLessThan(360);
    expect(grunt.groundY).toBeLessThan(450);

    // Move within melee range & lane tolerance
    grunt.x = 240;
    grunt.groundY = 405;
    stepEnemyAI(grunt, player, 16);
    expect(grunt.aiState).toBe('telegraph');

    // Finish windup -> attack -> recover
    stepEnemyAI(grunt, player, 460);
    expect(grunt.aiState).toBe('attack');
    const atkRes = stepEnemyAI(grunt, player, 16);
    expect(atkRes.attackBox).not.toBeNull();
    stepEnemyAI(grunt, player, 220);
    expect(grunt.aiState).toBe('recover');
  });

  it('Interrupts Volante wind-up/aiming on hit, applies knockback, and enters hurt stagger', () => {
    const player = createPlayerState(200, 400);
    const ranged = createEnemy('r1', 'volante_ranged', 460, 400);
    ranged.attackCooldownMs = 0;

    // Enter AIMING (telegraph)
    stepEnemyAI(ranged, player, 16);
    expect(ranged.aiState).toBe('telegraph');

    // Hit by Lampião interrupts telegraph into hurt stagger with knockback
    const hit = applyDamageToEnemy(ranged, 22, 180, 0, 280, 1);
    expect(hit).toBe(true);
    expect(ranged.aiState).toBe('hurt');
    expect(ranged.vx).toBe(180);
  });

  it('Ranged Volante bullet hits on groundY lane but misses when Lampião jumps (Z-height evasion)', () => {
    const player = createPlayerState(200, 400);
    const ranged = createEnemy('r1', 'volante_ranged', 460, 400);
    ranged.attackCooldownMs = 0;

    // Telegraph 0.6s -> shoot
    stepEnemyAI(ranged, player, 16);
    stepEnemyAI(ranged, player, 620);
    const shotRes = stepEnemyAI(ranged, player, 16);
    expect(shotRes.projectiles).toHaveLength(1);
    const bullet = shotRes.projectiles[0]!;

    // Place bullet at player X on ground
    bullet.x = player.x;
    const groundedHit = checkBody3DOverlap(
      {
        x: bullet.x,
        groundY: bullet.groundY,
        z: bullet.z,
        halfWidth: bullet.halfWidth,
        height: bullet.height,
      },
      {
        x: player.x,
        groundY: player.groundY,
        z: player.z,
        halfWidth: player.halfWidth,
        height: player.height,
      },
      bullet.laneTolerance
    );
    expect(groundedHit).toBe(true);

    // Lampião jumps high enough to evade the bullet along Z
    stepPlayerCombat(player, { ...idleInput, jumpJustPressed: true }, 16);
    stepPlayerCombat(player, idleInput, 180);
    expect(player.z).toBeGreaterThan(bullet.z + bullet.height);

    const jumpedHit = checkBody3DOverlap(
      {
        x: bullet.x,
        groundY: bullet.groundY,
        z: bullet.z,
        halfWidth: bullet.halfWidth,
        height: bullet.height,
      },
      {
        x: player.x,
        groundY: player.groundY,
        z: player.z,
        halfWidth: player.halfWidth,
        height: player.height,
      },
      bullet.laneTolerance
    );
    expect(jumpedHit).toBe(false);
  });

  it('WaveManager progresses through Wave 1 (2 Melee + 1 Ranged) -> Wave 2 (3 Melee + 2 Ranged) -> ONDA CONCLUÍDA', () => {
    const wm = createWaveManagerState();
    const enemies = [] as ReturnType<typeof createEnemy>[];

    // Advance past initial 600ms delay -> spawns Wave 1
    const w1 = stepWaveManager(wm, enemies, 0, 960, 700, VOLANTE_ENCOUNTER_WAVES);
    expect(w1.waveStarted).toBe(1);
    expect(wm.bannerText).toBe('ONDA 1');
    expect(w1.spawnedEnemies).toHaveLength(3);
    expect(w1.spawnedEnemies.filter((e) => e.type === 'volante_grunt')).toHaveLength(2);
    expect(w1.spawnedEnemies.filter((e) => e.type === 'volante_ranged')).toHaveLength(1);
    enemies.push(...w1.spawnedEnemies);

    // Clear Wave 1
    for (const e of enemies) {
      e.hp = 0;
      e.aiState = 'dead';
    }
    const w1Clear = stepWaveManager(wm, enemies, 0, 960, 16, VOLANTE_ENCOUNTER_WAVES);
    expect(w1Clear.waveCleared).toBe(1);
    expect(wm.waveActive).toBe(false);

    // Advance transition delay -> spawns Wave 2
    const w2 = stepWaveManager(wm, enemies, 0, 960, 1600, VOLANTE_ENCOUNTER_WAVES);
    expect(w2.waveStarted).toBe(2);
    expect(wm.bannerText).toBe('ONDA 2');
    expect(w2.spawnedEnemies).toHaveLength(5);
    expect(w2.spawnedEnemies.filter((e) => e.type === 'volante_grunt')).toHaveLength(3);
    expect(w2.spawnedEnemies.filter((e) => e.type === 'volante_ranged')).toHaveLength(2);
    enemies.push(...w2.spawnedEnemies);

    // Clear Wave 2 -> ONDA CONCLUÍDA
    for (const e of enemies) {
      e.hp = 0;
      e.aiState = 'dead';
    }
    const w2Clear = stepWaveManager(wm, enemies, 0, 960, 16, VOLANTE_ENCOUNTER_WAVES);
    expect(w2Clear.waveCleared).toBe(2);
    expect(w2Clear.allCompleted).toBe(true);
    expect(wm.allWavesCompleted).toBe(true);
    expect(wm.bannerText).toBe('ONDA CONCLUÍDA');
  });
});
