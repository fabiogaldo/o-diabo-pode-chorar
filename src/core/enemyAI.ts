import { clampToStageBounds } from './math25d';
import {
  AttackBoxEvent,
  BossPattern,
  DEFAULT_LANE_TOLERANCE,
  DEFAULT_STAGE_BOUNDS,
  EnemyState,
  EnemyType,
  GRAVITY_Z,
  PlayerState,
  Projectile,
  StageBounds,
} from './types';

export const GRUNT_MAX_HP = 60;
export const RANGED_MAX_HP = 45;
export const BOSS_MAX_HP = GRUNT_MAX_HP * 10; // 600

const BOSS_PATTERNS: readonly BossPattern[] = [
  'saber_rush',
  'revolver_spread',
  'stomp_shockwave',
];

let enemyAttackIdSeq = 10000;
let enemyProjIdSeq = 20000;

export function createEnemy(
  id: string,
  type: EnemyType,
  x: number,
  groundY: number
): EnemyState {
  const maxHp =
    type === 'boss_coronel'
      ? BOSS_MAX_HP
      : type === 'volante_ranged'
        ? RANGED_MAX_HP
        : type === 'training_dummy'
          ? 9999
          : GRUNT_MAX_HP;

  return {
    id,
    type,
    x,
    groundY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: -1,
    hp: maxHp,
    maxHp,
    halfWidth: type === 'boss_coronel' ? 30 : 20,
    height: type === 'boss_coronel' ? 78 : 62,
    aiState: type === 'training_dummy' ? 'idle' : 'chase',
    stateTimerMs: 0,
    telegraphDurationMs:
      type === 'volante_ranged' ? 600 : type === 'boss_coronel' ? 550 : 450,
    attackCooldownMs: 400,
    attackSpawned: false,
    lastHitAttackId: -1,
    hurtFlashMs: 0,
    bossPattern: 'saber_rush',
    bossPatternIndex: 0,
  };
}

export interface EnemyStepResult {
  attackBox: AttackBoxEvent | null;
  projectiles: Projectile[];
}

export function applyDamageToEnemy(
  enemy: EnemyState,
  damage: number,
  knockbackX: number,
  knockbackZ: number,
  staggerMs: number,
  attackId: number,
  isEspingardaJuggle: boolean = false
): boolean {
  if (enemy.aiState === 'dead' || enemy.lastHitAttackId === attackId) {
    return false;
  }

  enemy.lastHitAttackId = attackId;
  enemy.hp = Math.max(0, enemy.hp - damage);
  enemy.hurtFlashMs = 130;

  // Boss has hyper-armor during attack/telegraph unless killed, but still flashes & takes damage
  const bossArmor =
    enemy.type === 'boss_coronel' &&
    (enemy.aiState === 'telegraph' || enemy.aiState === 'attack');

  if (enemy.hp <= 0) {
    if (enemy.type === 'training_dummy') {
      // Training dummy resets its HP so players can keep practicing combos
      enemy.hp = enemy.maxHp;
      enemy.aiState = 'hurt';
      enemy.stateTimerMs = 0;
      enemy.vx = knockbackX * 0.4;
      enemy.vz = Math.max(enemy.vz, knockbackZ, 120);
      return true;
    }
    enemy.aiState = 'dead';
    enemy.stateTimerMs = 0;
    enemy.vx = knockbackX * 0.9;
    enemy.vz = Math.max(enemy.vz, knockbackZ, 180);
    return true;
  }

  if (!bossArmor) {
    enemy.aiState = 'hurt';
    enemy.stateTimerMs = 0;
    enemy.attackCooldownMs = Math.max(enemy.attackCooldownMs, staggerMs);
    enemy.vx = knockbackX;
    enemy.vy = 0;

    if (knockbackZ > 0) {
      enemy.vz = knockbackZ;
    } else if (enemy.z > 0 && isEspingardaJuggle) {
      // Espingarda extends air-juggle time
      enemy.vz = Math.max(enemy.vz, 175);
    }
  }

  return true;
}

function stepGruntAI(
  enemy: EnemyState,
  player: PlayerState,
  dtMs: number,
  result: EnemyStepResult
): void {
  const dx = player.x - enemy.x;
  const dy = player.groundY - enemy.groundY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (enemy.aiState === 'chase') {
    enemy.facing = dx >= 0 ? 1 : -1;
    const speedX = 135;
    const speedY = 105;

    enemy.vx = absDx > 48 ? enemy.facing * speedX : 0;
    enemy.vy = absDy > 12 ? Math.sign(dy) * speedY : 0;

    if (absDx <= 58 && absDy <= 18 && enemy.attackCooldownMs <= 0) {
      enemy.aiState = 'telegraph';
      enemy.stateTimerMs = 0;
      enemy.telegraphDurationMs = 450;
      enemy.attackSpawned = false;
      enemy.vx = 0;
      enemy.vy = 0;
    }
  } else if (enemy.aiState === 'telegraph') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= enemy.telegraphDurationMs) {
      enemy.aiState = 'attack';
      enemy.stateTimerMs = 0;
    }
  } else if (enemy.aiState === 'attack') {
    enemy.stateTimerMs += dtMs;
    if (!enemy.attackSpawned) {
      enemy.attackSpawned = true;
      const width = 58;
      result.attackBox = {
        id: enemyAttackIdSeq++,
        ownerId: enemy.id,
        ownerTeam: 'enemy',
        moveId: 'enemy_melee',
        weapon: 'enemy',
        hitbox: {
          x: enemy.facing === 1 ? enemy.x + 4 : enemy.x - 4 - width,
          width,
          groundY: enemy.groundY,
          laneTolerance: DEFAULT_LANE_TOLERANCE,
          z: enemy.z,
          height: 60,
        },
        damage: 12,
        knockbackX: enemy.facing * 120,
        knockbackZ: 0,
        staggerMs: 250,
        hitStopMs: 0,
        screenShake: 3,
        isFinisher: false,
        freezesStyleDecay: false,
      };
    }
    if (enemy.stateTimerMs >= 200) {
      enemy.aiState = 'recover';
      enemy.stateTimerMs = 0;
      enemy.attackCooldownMs = 900;
    }
  } else if (enemy.aiState === 'recover') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= 420) {
      enemy.aiState = 'chase';
      enemy.stateTimerMs = 0;
    }
  }
}

function stepRangedAI(
  enemy: EnemyState,
  player: PlayerState,
  dtMs: number,
  result: EnemyStepResult
): void {
  const dx = player.x - enemy.x;
  const dy = player.groundY - enemy.groundY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (enemy.aiState === 'chase' || enemy.aiState === 'reposition') {
    enemy.facing = dx >= 0 ? 1 : -1;
    const speedX = 120;
    const speedY = 115;

    if (absDx < 170) {
      // Back away to keep ranged distance
      enemy.vx = -enemy.facing * speedX;
      enemy.aiState = 'reposition';
    } else if (absDx > 350) {
      enemy.vx = enemy.facing * speedX;
      enemy.aiState = 'chase';
    } else {
      enemy.vx = 0;
    }

    enemy.vy = absDy > 12 ? Math.sign(dy) * speedY : 0;

    if (absDx >= 150 && absDx <= 390 && absDy <= 16 && enemy.attackCooldownMs <= 0) {
      enemy.aiState = 'telegraph';
      enemy.stateTimerMs = 0;
      enemy.telegraphDurationMs = 600;
      enemy.attackSpawned = false;
      enemy.vx = 0;
      enemy.vy = 0;
    }
  } else if (enemy.aiState === 'telegraph') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= enemy.telegraphDurationMs) {
      enemy.aiState = 'attack';
      enemy.stateTimerMs = 0;
    }
  } else if (enemy.aiState === 'attack') {
    enemy.stateTimerMs += dtMs;
    if (!enemy.attackSpawned) {
      enemy.attackSpawned = true;
      result.projectiles.push({
        id: enemyProjIdSeq++,
        ownerId: enemy.id,
        ownerTeam: 'enemy',
        kind: 'rifle_shot',
        x: enemy.x + enemy.facing * 24,
        groundY: enemy.groundY,
        z: enemy.z + 28,
        vx: enemy.facing * 540,
        vy: 0,
        laneTolerance: DEFAULT_LANE_TOLERANCE,
        halfWidth: 10,
        height: 20,
        damage: 10,
        staggerMs: 250,
        knockbackX: enemy.facing * 90,
        knockbackZ: 0,
        lifetimeMs: 1400,
        active: true,
        freezesStyleDecay: false,
      });
    }
    if (enemy.stateTimerMs >= 220) {
      enemy.aiState = 'recover';
      enemy.stateTimerMs = 0;
      enemy.attackCooldownMs = 1500;
    }
  } else if (enemy.aiState === 'recover') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= 500) {
      enemy.aiState = 'chase';
      enemy.stateTimerMs = 0;
    }
  }
}

function stepBossAI(
  enemy: EnemyState,
  player: PlayerState,
  dtMs: number,
  result: EnemyStepResult
): void {
  const dx = player.x - enemy.x;
  const dy = player.groundY - enemy.groundY;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (enemy.aiState === 'chase') {
    enemy.facing = dx >= 0 ? 1 : -1;
    enemy.vx = absDx > 65 ? enemy.facing * 155 : 0;
    enemy.vy = absDy > 14 ? Math.sign(dy) * 125 : 0;

    if (enemy.attackCooldownMs <= 0) {
      const pattern = BOSS_PATTERNS[enemy.bossPatternIndex % BOSS_PATTERNS.length] ?? 'saber_rush';

      const canStart =
        pattern === 'revolver_spread'
          ? absDy <= 26
          : pattern === 'saber_rush'
            ? absDy <= 24
            : absDx <= 180 && absDy <= 38;

      if (canStart) {
        enemy.bossPattern = pattern;
        enemy.bossPatternIndex += 1;
        enemy.aiState = 'telegraph';
        enemy.stateTimerMs = 0;
        enemy.attackSpawned = false;
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.telegraphDurationMs =
          pattern === 'saber_rush' ? 520 : pattern === 'revolver_spread' ? 580 : 620;
        if (pattern === 'stomp_shockwave') {
          enemy.vz = 260;
        }
      }
    }
  } else if (enemy.aiState === 'telegraph') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= enemy.telegraphDurationMs) {
      enemy.aiState = 'attack';
      enemy.stateTimerMs = 0;
      if (enemy.bossPattern === 'saber_rush') {
        enemy.vx = enemy.facing * 450;
      }
    }
  } else if (enemy.aiState === 'attack') {
    enemy.stateTimerMs += dtMs;

    if (enemy.bossPattern === 'saber_rush') {
      if (!enemy.attackSpawned && enemy.stateTimerMs >= 80) {
        enemy.attackSpawned = true;
        const width = 84;
        result.attackBox = {
          id: enemyAttackIdSeq++,
          ownerId: enemy.id,
          ownerTeam: 'enemy',
          moveId: 'boss_saber',
          weapon: 'enemy',
          hitbox: {
            x: enemy.facing === 1 ? enemy.x : enemy.x - width,
            width,
            groundY: enemy.groundY,
            laneTolerance: DEFAULT_LANE_TOLERANCE + 6,
            z: enemy.z,
            height: 74,
          },
          damage: 18,
          knockbackX: enemy.facing * 200,
          knockbackZ: 0,
          staggerMs: 320,
          hitStopMs: 0,
          screenShake: 5,
          isFinisher: false,
          freezesStyleDecay: false,
        };
      }
      if (enemy.stateTimerMs >= 360) {
        enemy.vx = 0;
        enemy.aiState = 'recover';
        enemy.stateTimerMs = 0;
        enemy.attackCooldownMs = 1100;
      }
    } else if (enemy.bossPattern === 'revolver_spread') {
      if (!enemy.attackSpawned) {
        enemy.attackSpawned = true;
        const spreadVy = [-90, 0, 90];
        for (const svy of spreadVy) {
          result.projectiles.push({
            id: enemyProjIdSeq++,
            ownerId: enemy.id,
            ownerTeam: 'enemy',
            kind: 'revolver_shot',
            x: enemy.x + enemy.facing * 28,
            groundY: enemy.groundY,
            z: enemy.z + 32,
            vx: enemy.facing * 490,
            vy: svy,
            laneTolerance: DEFAULT_LANE_TOLERANCE,
            halfWidth: 10,
            height: 22,
            damage: 11,
            staggerMs: 260,
            knockbackX: enemy.facing * 100,
            knockbackZ: 0,
            lifetimeMs: 1400,
            active: true,
            freezesStyleDecay: false,
          });
        }
      }
      if (enemy.stateTimerMs >= 260) {
        enemy.aiState = 'recover';
        enemy.stateTimerMs = 0;
        enemy.attackCooldownMs = 1200;
      }
    } else {
      // stomp_shockwave
      if (!enemy.attackSpawned) {
        enemy.attackSpawned = true;
        const width = 190;
        result.attackBox = {
          id: enemyAttackIdSeq++,
          ownerId: enemy.id,
          ownerTeam: 'enemy',
          moveId: 'boss_stomp',
          weapon: 'enemy',
          hitbox: {
            x: enemy.x - width / 2,
            width,
            groundY: enemy.groundY,
            laneTolerance: 42,
            z: 0,
            height: 44,
          },
          damage: 20,
          knockbackX: (player.x >= enemy.x ? 1 : -1) * 180,
          knockbackZ: 180,
          staggerMs: 360,
          hitStopMs: 0,
          screenShake: 8,
          isFinisher: false,
          freezesStyleDecay: false,
        };
      }
      if (enemy.stateTimerMs >= 320) {
        enemy.aiState = 'recover';
        enemy.stateTimerMs = 0;
        enemy.attackCooldownMs = 1300;
      }
    }
  } else if (enemy.aiState === 'recover') {
    enemy.stateTimerMs += dtMs;
    if (enemy.stateTimerMs >= 460) {
      enemy.aiState = 'chase';
      enemy.stateTimerMs = 0;
    }
  }
}

export function stepEnemyAI(
  enemy: EnemyState,
  player: PlayerState,
  dtMs: number,
  bounds: StageBounds = DEFAULT_STAGE_BOUNDS
): EnemyStepResult {
  const result: EnemyStepResult = {
    attackBox: null,
    projectiles: [],
  };

  const dtSec = dtMs / 1000;
  enemy.hurtFlashMs = Math.max(0, enemy.hurtFlashMs - dtMs);
  enemy.attackCooldownMs = Math.max(0, enemy.attackCooldownMs - dtMs);

  if (enemy.aiState === 'dead') {
    enemy.stateTimerMs += dtMs;
    enemy.vx *= Math.pow(0.06, dtSec);
    enemy.x += enemy.vx * dtSec;
    if (enemy.z > 0 || enemy.vz !== 0) {
      enemy.z += enemy.vz * dtSec;
      enemy.vz -= GRAVITY_Z * dtSec;
      if (enemy.z <= 0) {
        enemy.z = 0;
        enemy.vz = 0;
      }
    }
    const clamped = clampToStageBounds(enemy.x, enemy.groundY, bounds);
    enemy.x = clamped.x;
    enemy.groundY = clamped.groundY;
    return result;
  }

  if (enemy.aiState === 'hurt') {
    enemy.stateTimerMs += dtMs;
    enemy.vx *= Math.pow(0.08, dtSec);
    if (enemy.z <= 0 && enemy.stateTimerMs >= 260) {
      enemy.aiState = enemy.type === 'training_dummy' ? 'idle' : 'chase';
      enemy.stateTimerMs = 0;
      enemy.vx = 0;
    }
  } else if (enemy.type !== 'training_dummy') {
    if (enemy.type === 'volante_grunt') {
      stepGruntAI(enemy, player, dtMs, result);
    } else if (enemy.type === 'volante_ranged') {
      stepRangedAI(enemy, player, dtMs, result);
    } else {
      stepBossAI(enemy, player, dtMs, result);
    }
  }

  // Integrate position & Z physics
  enemy.x += enemy.vx * dtSec;
  enemy.groundY += enemy.vy * dtSec;

  if (enemy.z > 0 || enemy.vz !== 0) {
    enemy.z += enemy.vz * dtSec;
    enemy.vz -= GRAVITY_Z * dtSec;
    if (enemy.z <= 0) {
      enemy.z = 0;
      enemy.vz = 0;
    }
  }

  const clamped = clampToStageBounds(enemy.x, enemy.groundY, bounds);
  enemy.x = clamped.x;
  enemy.groundY = clamped.groundY;

  return result;
}
