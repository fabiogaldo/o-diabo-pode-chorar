import { describe, expect, it } from 'vitest';
import { createPlayerState } from '../combatEngine';
import { BOSS_MAX_HP, createEnemy, GRUNT_MAX_HP, stepEnemyAI } from '../enemyAI';
import { createSimulationWorld, stepSimulation } from '../stageManager';
import { InputState, WaveZoneConfig } from '../types';

const idleInput: InputState = {
  moveX: 0,
  moveY: 0,
  meleeJustPressed: false,
  rangedJustPressed: false,
  jumpJustPressed: false,
  dashJustPressed: false,
};

describe('enemyAI and stageManager', () => {
  it('Soldado Volante approaches on groundY lane, telegraphs, and attacks', () => {
    const player = createPlayerState(200, 400);
    const grunt = createEnemy('g1', 'volante_grunt', 240, 400);
    grunt.attackCooldownMs = 0;

    // Enters telegraph
    stepEnemyAI(grunt, player, 16);
    expect(grunt.aiState).toBe('telegraph');

    // Completes 450ms telegraph -> attack
    stepEnemyAI(grunt, player, 460);
    expect(grunt.aiState).toBe('attack');

    const res = stepEnemyAI(grunt, player, 16);
    expect(res.attackBox).not.toBeNull();
    expect(res.attackBox?.damage).toBe(12);
  });

  it('Atirador Volante telegraphs for 0.6s and fires a rifle shot', () => {
    const player = createPlayerState(200, 400);
    const ranged = createEnemy('r1', 'volante_ranged', 460, 400);
    ranged.attackCooldownMs = 0;

    stepEnemyAI(ranged, player, 16);
    expect(ranged.aiState).toBe('telegraph');
    expect(ranged.telegraphDurationMs).toBe(600);

    // Still telegraphing at 500ms
    stepEnemyAI(ranged, player, 500);
    expect(ranged.aiState).toBe('telegraph');

    // Transitions to attack after 600ms and spawns rifle_shot
    stepEnemyAI(ranged, player, 120);
    expect(ranged.aiState).toBe('attack');
    const res = stepEnemyAI(ranged, player, 16);
    expect(res.projectiles).toHaveLength(1);
    expect(res.projectiles[0]?.kind).toBe('rifle_shot');
  });

  it('Boss Coronel Tenório has 10x grunt HP and alternates saber rush, 3-shot revolver spread, and stomp shockwave', () => {
    expect(BOSS_MAX_HP).toBe(GRUNT_MAX_HP * 10);

    const player = createPlayerState(300, 400);
    const boss = createEnemy('boss', 'boss_coronel', 400, 400);
    boss.attackCooldownMs = 0;

    // Pattern 1: saber_rush
    stepEnemyAI(boss, player, 16);
    expect(boss.bossPattern).toBe('saber_rush');
    stepEnemyAI(boss, player, 550); // finish telegraph
    const saberRes = stepEnemyAI(boss, player, 100);
    expect(saberRes.attackBox?.moveId).toBe('boss_saber');

    // Finish saber_rush & recover
    boss.aiState = 'chase';
    boss.attackCooldownMs = 0;

    // Pattern 2: revolver_spread
    stepEnemyAI(boss, player, 16);
    expect(boss.bossPattern).toBe('revolver_spread');
    stepEnemyAI(boss, player, 600); // finish telegraph
    const spreadRes = stepEnemyAI(boss, player, 20);
    expect(spreadRes.projectiles).toHaveLength(3);
    expect(spreadRes.projectiles.every((p) => p.kind === 'revolver_shot')).toBe(true);

    // Pattern 3: stomp_shockwave (ensure boss is within 180px stomp range)
    boss.aiState = 'chase';
    boss.attackCooldownMs = 0;
    boss.x = 380;
    stepEnemyAI(boss, player, 16);
    expect(boss.bossPattern).toBe('stomp_shockwave');
    stepEnemyAI(boss, player, 650); // finish telegraph
    const stompRes = stepEnemyAI(boss, player, 20);
    expect(stompRes.attackBox?.moveId).toBe('boss_stomp');
  });

  it('StageManager locks wave arena, shows GO -> on clear, and triggers victory on Boss defeat', () => {
    const testWaves: WaveZoneConfig[] = [
      {
        id: 1,
        triggerX: 250,
        lockMinX: 100,
        lockMaxX: 500,
        isBossWave: false,
        spawns: [{ type: 'volante_grunt', x: 300, groundY: 400 }],
      },
      {
        id: 2,
        triggerX: 600,
        lockMinX: 450,
        lockMaxX: 900,
        isBossWave: true,
        spawns: [{ type: 'boss_coronel', x: 750, groundY: 400 }],
      },
    ];

    const world = createSimulationWorld(testWaves);
    world.player.x = 260;

    const startEv = stepSimulation(world, idleInput, 16);
    expect(startEv.waveStartedId).toBe(1);
    expect(world.activeWaveId).toBe(1);
    expect(world.activeBounds.maxX).toBe(500);

    // Defeat wave 1 enemy
    world.enemies[0]!.hp = 0;
    world.enemies[0]!.aiState = 'dead';
    const clearEv = stepSimulation(world, idleInput, 16);
    expect(clearEv.waveClearedId).toBe(1);
    expect(world.showGoPrompt).toBe(true);
    expect(world.outcome).toBe('playing');

    // Trigger Boss wave
    world.player.x = 620;
    const bossStartEv = stepSimulation(world, idleInput, 16);
    expect(bossStartEv.waveStartedId).toBe(2);
    expect(world.showGoPrompt).toBe(false);

    // Defeat Boss -> Victory
    const boss = world.enemies.find((e) => e.type === 'boss_coronel')!;
    boss.hp = 0;
    boss.aiState = 'dead';
    stepSimulation(world, idleInput, 16);
    expect(world.outcome).toBe('victory');
  });
});
