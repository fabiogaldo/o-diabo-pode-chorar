import { applyDamageToPlayer, createPlayerState, stepPlayerCombat } from './combatEngine';
import { applyDamageToEnemy, createEnemy, stepEnemyAI } from './enemyAI';
import { checkBody3DOverlap, checkHitbox3DOverlap, clampToStageBounds } from './math25d';
import {
  createStyleState,
  freezeStyleDecay,
  penalizeStyleOnDamage,
  registerStyleHit,
  stepStyleSystem,
} from './styleSystem';
import {
  DEFAULT_STAGE_BOUNDS,
  EnemyState,
  InputState,
  PlayerState,
  Projectile,
  StageBounds,
  StageOutcome,
  StyleRankTier,
  StyleState,
  WaveZoneConfig,
} from './types';

export const STAGE_1_WAVES: readonly WaveZoneConfig[] = [
  {
    id: 1,
    triggerX: 460,
    lockMinX: 40,
    lockMaxX: 980,
    isBossWave: false,
    spawns: [
      { type: 'volante_grunt', x: 760, groundY: 350 },
      { type: 'volante_grunt', x: 840, groundY: 440 },
      { type: 'volante_ranged', x: 910, groundY: 395 },
    ],
  },
  {
    id: 2,
    triggerX: 1420,
    lockMinX: 1020,
    lockMaxX: 1980,
    isBossWave: false,
    spawns: [
      { type: 'volante_grunt', x: 1720, groundY: 340 },
      { type: 'volante_grunt', x: 1780, groundY: 455 },
      { type: 'volante_ranged', x: 1880, groundY: 360 },
      { type: 'volante_ranged', x: 1910, groundY: 445 },
    ],
  },
  {
    id: 3,
    triggerX: 2400,
    lockMinX: 2180,
    lockMaxX: 3160,
    isBossWave: true,
    spawns: [
      { type: 'volante_grunt', x: 2820, groundY: 340 },
      { type: 'boss_coronel', x: 2980, groundY: 400 },
    ],
  },
];

export interface SimulationEvents {
  hitStopMs: number;
  screenShake: number;
  playerSlashed: boolean;
  playerShot: boolean;
  playerDashed: boolean;
  playerJumped: boolean;
  enemyHitCount: number;
  playerHurt: boolean;
  styleRankedUp: boolean;
  newStyleTier: StyleRankTier | null;
  waveStartedId: number | null;
  waveClearedId: number | null;
}

export interface SimulationWorld {
  player: PlayerState;
  enemies: EnemyState[];
  projectiles: Projectile[];
  style: StyleState;
  waves: readonly WaveZoneConfig[];
  completedWaveIds: number[];
  activeWaveId: number | null;
  activeBounds: StageBounds;
  showGoPrompt: boolean;
  hitStopRemainingMs: number;
  outcome: StageOutcome;
  elapsedMs: number;
  enemyIdCounter: number;
}

export function createSimulationWorld(
  waves: readonly WaveZoneConfig[] = STAGE_1_WAVES
): SimulationWorld {
  return {
    player: createPlayerState(180, 400),
    enemies: [],
    projectiles: [],
    style: createStyleState(),
    waves,
    completedWaveIds: [],
    activeWaveId: null,
    activeBounds: { ...DEFAULT_STAGE_BOUNDS },
    showGoPrompt: false,
    hitStopRemainingMs: 0,
    outcome: 'playing',
    elapsedMs: 0,
    enemyIdCounter: 1,
  };
}

function getBossEnemy(world: SimulationWorld): EnemyState | undefined {
  return world.enemies.find((e) => e.type === 'boss_coronel');
}

export function getActiveBoss(world: SimulationWorld): EnemyState | null {
  const boss = getBossEnemy(world);
  if (!boss || boss.aiState === 'dead') {
    return null;
  }
  return boss;
}

function updateWaveProgression(
  world: SimulationWorld,
  events: SimulationEvents
): void {
  // Check if active wave is cleared
  if (world.activeWaveId !== null) {
    const alive = world.enemies.some((e) => e.aiState !== 'dead');
    if (!alive) {
      const clearedId = world.activeWaveId;
      world.completedWaveIds.push(clearedId);
      world.activeWaveId = null;
      world.activeBounds = { ...DEFAULT_STAGE_BOUNDS };
      events.waveClearedId = clearedId;

      const waveCfg = world.waves.find((w) => w.id === clearedId);
      if (waveCfg?.isBossWave) {
        world.outcome = 'victory';
        world.showGoPrompt = false;
      } else {
        world.showGoPrompt = true;
      }
    }
    return;
  }

  // Check if player crossed the next uncompleted wave trigger
  for (const wave of world.waves) {
    if (world.completedWaveIds.includes(wave.id)) {
      continue;
    }
    if (world.player.x >= wave.triggerX) {
      world.activeWaveId = wave.id;
      world.showGoPrompt = false;
      world.activeBounds = {
        minX: wave.lockMinX,
        maxX: wave.lockMaxX,
        minGroundY: DEFAULT_STAGE_BOUNDS.minGroundY,
        maxGroundY: DEFAULT_STAGE_BOUNDS.maxGroundY,
      };
      for (const spawn of wave.spawns) {
        const clamped = clampToStageBounds(spawn.x, spawn.groundY, world.activeBounds);
        world.enemies.push(
          createEnemy(`enemy_${world.enemyIdCounter++}`, spawn.type, clamped.x, clamped.groundY)
        );
      }
      events.waveStartedId = wave.id;
      break;
    }
  }
}

export function stepSimulation(
  world: SimulationWorld,
  input: InputState,
  dtMs: number
): SimulationEvents {
  const events: SimulationEvents = {
    hitStopMs: 0,
    screenShake: 0,
    playerSlashed: false,
    playerShot: false,
    playerDashed: false,
    playerJumped: false,
    enemyHitCount: 0,
    playerHurt: false,
    styleRankedUp: false,
    newStyleTier: null,
    waveStartedId: null,
    waveClearedId: null,
  };

  if (world.outcome !== 'playing') {
    return events;
  }

  world.elapsedMs += dtMs;

  if (world.hitStopRemainingMs > 0) {
    world.hitStopRemainingMs = Math.max(0, world.hitStopRemainingMs - dtMs);
    return events;
  }

  // 1. Wave triggers & lock zones
  updateWaveProgression(world, events);
  if (world.outcome !== 'playing') {
    return events;
  }

  // 2. Player combat & movement
  const playerRes = stepPlayerCombat(world.player, input, dtMs, world.activeBounds);
  events.playerSlashed = playerRes.triggeredMelee;
  events.playerShot = playerRes.triggeredShot;
  events.playerDashed = playerRes.triggeredDash;
  events.playerJumped = playerRes.triggeredJump;

  if (playerRes.triggeredShot) {
    freezeStyleDecay(world.style);
  }
  for (const proj of playerRes.spawnedProjectiles) {
    world.projectiles.push(proj);
  }

  // 3. Player melee attack hitbox vs enemies
  const playerAttack = world.player.activeAttack;
  if (playerAttack && playerAttack.weapon !== 'enemy') {
    let anyHit = false;
    for (const enemy of world.enemies) {
      if (enemy.aiState === 'dead') {
        continue;
      }
      const overlap = checkHitbox3DOverlap(playerAttack.hitbox, {
        x: enemy.x,
        groundY: enemy.groundY,
        z: enemy.z,
        halfWidth: enemy.halfWidth,
        height: enemy.height,
      });
      if (overlap) {
        const hit = applyDamageToEnemy(
          enemy,
          playerAttack.damage,
          playerAttack.knockbackX,
          playerAttack.knockbackZ,
          playerAttack.staggerMs,
          playerAttack.id,
          false
        );
        if (hit) {
          anyHit = true;
          events.enemyHitCount += 1;
          const styleRes = registerStyleHit(
            world.style,
            playerAttack.moveId as 'peixeira_1' | 'peixeira_2' | 'peixeira_3' | 'peixeira_air',
            'peixeira',
            false
          );
          if (styleRes.rankedUp) {
            events.styleRankedUp = true;
            events.newStyleTier = styleRes.newTier;
          }
        }
      }
    }

    if (anyHit && playerAttack.hitStopMs > 0) {
      world.hitStopRemainingMs = Math.max(world.hitStopRemainingMs, playerAttack.hitStopMs);
      events.hitStopMs = playerAttack.hitStopMs;
    }
    if (anyHit && playerAttack.screenShake > 0) {
      events.screenShake = Math.max(events.screenShake, playerAttack.screenShake);
    }
  }

  // 4. Enemy AI & enemy melee attacks vs player
  for (const enemy of world.enemies) {
    const enemyRes = stepEnemyAI(enemy, world.player, dtMs, world.activeBounds);
    for (const proj of enemyRes.projectiles) {
      world.projectiles.push(proj);
    }
    if (enemyRes.attackBox) {
      const hitPlayer = checkHitbox3DOverlap(enemyRes.attackBox.hitbox, {
        x: world.player.x,
        groundY: world.player.groundY,
        z: world.player.z,
        halfWidth: world.player.halfWidth,
        height: world.player.height,
      });
      if (hitPlayer) {
        const damaged = applyDamageToPlayer(
          world.player,
          enemyRes.attackBox.damage,
          enemyRes.attackBox.knockbackX
        );
        if (damaged) {
          events.playerHurt = true;
          events.screenShake = Math.max(events.screenShake, enemyRes.attackBox.screenShake);
          penalizeStyleOnDamage(world.style);
        }
      }
    }
  }

  // 5. Projectiles
  const dtSec = dtMs / 1000;
  for (const proj of world.projectiles) {
    if (!proj.active) {
      continue;
    }
    proj.x += proj.vx * dtSec;
    proj.groundY += proj.vy * dtSec;
    proj.lifetimeMs -= dtMs;

    if (
      proj.lifetimeMs <= 0 ||
      proj.x < world.activeBounds.minX - 60 ||
      proj.x > world.activeBounds.maxX + 60
    ) {
      proj.active = false;
      continue;
    }

    if (proj.ownerTeam === 'player') {
      for (const enemy of world.enemies) {
        if (enemy.aiState === 'dead') {
          continue;
        }
        const hit = checkBody3DOverlap(
          {
            x: proj.x,
            groundY: proj.groundY,
            z: proj.z,
            halfWidth: proj.halfWidth,
            height: proj.height,
          },
          {
            x: enemy.x,
            groundY: enemy.groundY,
            z: enemy.z,
            halfWidth: enemy.halfWidth,
            height: enemy.height,
          },
          proj.laneTolerance
        );
        if (hit) {
          const applied = applyDamageToEnemy(
            enemy,
            proj.damage,
            proj.knockbackX,
            enemy.z > 0 ? 140 : 0,
            proj.staggerMs,
            proj.id,
            true
          );
          if (applied) {
            proj.active = false;
            events.enemyHitCount += 1;
            const styleRes = registerStyleHit(
              world.style,
              'espingarda_shot',
              'espingarda',
              proj.freezesStyleDecay
            );
            if (styleRes.rankedUp) {
              events.styleRankedUp = true;
              events.newStyleTier = styleRes.newTier;
            }
            break;
          }
        }
      }
    } else {
      const hitPlayer = checkBody3DOverlap(
        {
          x: proj.x,
          groundY: proj.groundY,
          z: proj.z,
          halfWidth: proj.halfWidth,
          height: proj.height,
        },
        {
          x: world.player.x,
          groundY: world.player.groundY,
          z: world.player.z,
          halfWidth: world.player.halfWidth,
          height: world.player.height,
        },
        proj.laneTolerance
      );
      if (hitPlayer) {
        const damaged = applyDamageToPlayer(world.player, proj.damage, proj.knockbackX);
        proj.active = false;
        if (damaged) {
          events.playerHurt = true;
          events.screenShake = Math.max(events.screenShake, 4);
          penalizeStyleOnDamage(world.style);
        }
      }
    }
  }

  // Prune inactive projectiles and long-dead non-boss enemies
  world.projectiles = world.projectiles.filter((p) => p.active);
  world.enemies = world.enemies.filter(
    (e) => !(e.aiState === 'dead' && e.stateTimerMs > 1200)
  );

  // 6. Style Rank decay
  stepStyleSystem(world.style, dtMs);

  // 7. Check defeat
  if (world.player.action === 'dead') {
    world.outcome = 'defeat';
  }

  // 8. Re-check wave clear in case last enemy died this tick
  if (world.outcome === 'playing' && world.activeWaveId !== null) {
    const alive = world.enemies.some((e) => e.aiState !== 'dead');
    if (!alive) {
      updateWaveProgression(world, events);
    }
  }

  return events;
}
