import { clampToStageBounds } from './math25d';
import {
  AttackBoxEvent,
  DEFAULT_LANE_TOLERANCE,
  DEFAULT_STAGE_BOUNDS,
  Facing,
  GRAVITY_Z,
  InputState,
  PlayerState,
  Projectile,
  StageBounds,
} from './types';

export const PLAYER_MAX_HP = 120;
export const PLAYER_SPEED_X = 270;
export const PLAYER_SPEED_Y = 185;
export const JUMP_VELOCITY_Z = 660;
export const DASH_SPEED = 560;
export const DASH_DURATION_MS = 180;
export const DASH_IFRAMES_MS = 220;
export const DASH_COOLDOWN_MS = 450;
export const SHOOT_DURATION_MS = 210;
export const SHOOT_COOLDOWN_MS = 340;
export const HURT_DURATION_MS = 250;
export const HURT_IFRAMES_MS = 650;

export interface PlayerStepResult {
  spawnedProjectiles: Projectile[];
  triggeredDash: boolean;
  triggeredJump: boolean;
  triggeredMelee: boolean;
  triggeredShot: boolean;
}

let projectileIdSeq = 1;

export function createPlayerState(x: number = 180, groundY: number = 400): PlayerState {
  return {
    id: 'lampiao',
    x,
    groundY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: 1,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    halfWidth: 22,
    height: 64,
    action: 'idle',
    actionTimerMs: 0,
    actionDurationMs: 0,
    comboBuffered: false,
    attackSpawned: false,
    invulnTimerMs: 0,
    dashCooldownMs: 0,
    shootCooldownMs: 0,
    attackIdCounter: 1,
    activeAttack: null,
  };
}

function startAttack(
  player: PlayerState,
  action: 'attack_1' | 'attack_2' | 'attack_3' | 'air_slash',
  durationMs: number
): void {
  player.action = action;
  player.actionTimerMs = 0;
  player.actionDurationMs = durationMs;
  player.comboBuffered = false;
  player.attackSpawned = false;
  player.activeAttack = null;
  if (action !== 'air_slash') {
    player.vx = player.facing * 45;
    player.vy = 0;
  }
}

function createMeleeAttackBox(player: PlayerState): AttackBoxEvent {
  const id = player.attackIdCounter++;
  const dir: Facing = player.facing;

  if (player.action === 'attack_1') {
    const width = 70;
    return {
      id,
      ownerId: player.id,
      ownerTeam: 'player',
      moveId: 'peixeira_1',
      weapon: 'peixeira',
      hitbox: {
        x: dir === 1 ? player.x + 8 : player.x - 8 - width,
        width,
        groundY: player.groundY,
        laneTolerance: DEFAULT_LANE_TOLERANCE,
        z: player.z,
        height: 64,
      },
      damage: 18,
      knockbackX: dir * 65,
      knockbackZ: 0,
      staggerMs: 240,
      hitStopMs: 0,
      screenShake: 1.5,
      isFinisher: false,
      freezesStyleDecay: false,
    };
  }

  if (player.action === 'attack_2') {
    const width = 76;
    return {
      id,
      ownerId: player.id,
      ownerTeam: 'player',
      moveId: 'peixeira_2',
      weapon: 'peixeira',
      hitbox: {
        x: dir === 1 ? player.x + 8 : player.x - 8 - width,
        width,
        groundY: player.groundY,
        laneTolerance: DEFAULT_LANE_TOLERANCE,
        z: player.z,
        height: 68,
      },
      damage: 22,
      knockbackX: dir * 85,
      knockbackZ: 0,
      staggerMs: 280,
      hitStopMs: 0,
      screenShake: 2.5,
      isFinisher: false,
      freezesStyleDecay: false,
    };
  }

  if (player.action === 'attack_3') {
    const width = 98;
    return {
      id,
      ownerId: player.id,
      ownerTeam: 'player',
      moveId: 'peixeira_3',
      weapon: 'peixeira',
      hitbox: {
        x: dir === 1 ? player.x + 4 : player.x - 4 - width,
        width,
        groundY: player.groundY,
        laneTolerance: DEFAULT_LANE_TOLERANCE + 6,
        z: player.z,
        height: 76,
      },
      damage: 38,
      knockbackX: dir * 260,
      knockbackZ: 240,
      staggerMs: 460,
      hitStopMs: 45,
      screenShake: 7,
      isFinisher: true,
      freezesStyleDecay: false,
    };
  }

  // air_slash
  const width = 80;
  return {
    id,
    ownerId: player.id,
    ownerTeam: 'player',
    moveId: 'peixeira_air',
    weapon: 'peixeira',
    hitbox: {
      x: dir === 1 ? player.x + 6 : player.x - 6 - width,
      width,
      groundY: player.groundY,
      laneTolerance: DEFAULT_LANE_TOLERANCE + 4,
      z: Math.max(0, player.z - 12),
      height: 78,
    },
    damage: 26,
    knockbackX: dir * 115,
    knockbackZ: 130,
    staggerMs: 320,
    hitStopMs: 18,
    screenShake: 3.5,
    isFinisher: false,
    freezesStyleDecay: false,
  };
}

function createEspingardaProjectile(player: PlayerState): Projectile {
  const dir = player.facing;
  return {
    id: projectileIdSeq++,
    ownerId: player.id,
    ownerTeam: 'player',
    kind: 'espingarda_pellet',
    x: player.x + dir * 28,
    groundY: player.groundY,
    z: player.z + 28,
    vx: dir * 780,
    vy: 0,
    laneTolerance: DEFAULT_LANE_TOLERANCE,
    halfWidth: 16,
    height: 26,
    damage: 12,
    staggerMs: 380,
    knockbackX: dir * 95,
    knockbackZ: 130,
    lifetimeMs: 650,
    active: true,
    freezesStyleDecay: true,
  };
}

export function stepPlayerCombat(
  player: PlayerState,
  input: InputState,
  dtMs: number,
  bounds: StageBounds = DEFAULT_STAGE_BOUNDS
): PlayerStepResult {
  const result: PlayerStepResult = {
    spawnedProjectiles: [],
    triggeredDash: false,
    triggeredJump: false,
    triggeredMelee: false,
    triggeredShot: false,
  };

  if (player.action === 'dead') {
    player.activeAttack = null;
    return result;
  }

  const dtSec = dtMs / 1000;
  player.invulnTimerMs = Math.max(0, player.invulnTimerMs - dtMs);
  player.dashCooldownMs = Math.max(0, player.dashCooldownMs - dtMs);
  player.shootCooldownMs = Math.max(0, player.shootCooldownMs - dtMs);
  player.activeAttack = null;

  const isAirborne = player.z > 0 || player.vz > 0;
  const isAttacking =
    player.action === 'attack_1' ||
    player.action === 'attack_2' ||
    player.action === 'attack_3' ||
    player.action === 'air_slash';

  // Normalize movement vector
  let mx = input.moveX;
  let my = input.moveY;
  const mag = Math.hypot(mx, my);
  if (mag > 1) {
    mx /= mag;
    my /= mag;
  }

  // Handle hurt state
  if (player.action === 'hurt') {
    player.actionTimerMs += dtMs;
    player.vx *= Math.pow(0.08, dtSec);
    if (player.actionTimerMs >= player.actionDurationMs) {
      player.action = player.z > 0 ? 'jump' : 'idle';
      player.actionTimerMs = 0;
    }
  } else if (player.action === 'dash') {
    player.actionTimerMs += dtMs;
    if (player.actionTimerMs >= player.actionDurationMs) {
      player.action = player.z > 0 ? 'jump' : 'idle';
      player.vx = 0;
      player.vy = 0;
    }
  } else {
    // Dash can cancel idle, move, jump, or attack recovery
    if (input.dashJustPressed && player.dashCooldownMs <= 0) {
      if (mx !== 0) {
        player.facing = mx > 0 ? 1 : -1;
      }
      player.action = 'dash';
      player.actionTimerMs = 0;
      player.actionDurationMs = DASH_DURATION_MS;
      player.vx = player.facing * DASH_SPEED;
      player.vy = my * (PLAYER_SPEED_Y * 0.5);
      player.invulnTimerMs = Math.max(player.invulnTimerMs, DASH_IFRAMES_MS);
      player.dashCooldownMs = DASH_COOLDOWN_MS;
      player.comboBuffered = false;
      result.triggeredDash = true;
    } else if (isAttacking) {
      player.actionTimerMs += dtMs;

      // Buffer next combo hit during attack_1 or attack_2
      if (
        input.meleeJustPressed &&
        (player.action === 'attack_1' || player.action === 'attack_2')
      ) {
        player.comboBuffered = true;
      }

      // Allow canceling into Espingarda shot after active frame
      const triggerTime = player.action === 'attack_3' ? 100 : 60;
      if (!player.attackSpawned && player.actionTimerMs >= triggerTime) {
        player.attackSpawned = true;
        player.activeAttack = createMeleeAttackBox(player);
        result.triggeredMelee = true;
      }

      if (
        input.rangedJustPressed &&
        player.shootCooldownMs <= 0 &&
        player.actionTimerMs >= triggerTime
      ) {
        if (mx !== 0) {
          player.facing = mx > 0 ? 1 : -1;
        }
        player.action = 'shoot';
        player.actionTimerMs = 0;
        player.actionDurationMs = SHOOT_DURATION_MS;
        player.shootCooldownMs = SHOOT_COOLDOWN_MS;
        player.vx = -player.facing * 60;
        player.vy = 0;
        if (player.z > 0) {
          player.vz = Math.max(player.vz, 160);
        }
        result.spawnedProjectiles.push(createEspingardaProjectile(player));
        result.triggeredShot = true;
      } else if (player.actionTimerMs >= player.actionDurationMs) {
        if (player.comboBuffered && player.action === 'attack_1') {
          startAttack(player, 'attack_2', 240);
        } else if (player.comboBuffered && player.action === 'attack_2') {
          startAttack(player, 'attack_3', 360);
        } else {
          player.action = player.z > 0 ? 'jump' : 'idle';
          player.actionTimerMs = 0;
          player.comboBuffered = false;
        }
      }
    } else if (player.action === 'shoot') {
      player.actionTimerMs += dtMs;
      player.vx *= Math.pow(0.05, dtSec);
      if (player.actionTimerMs >= player.actionDurationMs) {
        player.action = player.z > 0 ? 'jump' : 'idle';
        player.actionTimerMs = 0;
      }
    } else {
      // Free movement / idle / jump
      if (mx !== 0) {
        player.facing = mx > 0 ? 1 : -1;
      }
      player.vx = mx * PLAYER_SPEED_X;
      player.vy = my * PLAYER_SPEED_Y;

      if (input.jumpJustPressed && !isAirborne) {
        player.vz = JUMP_VELOCITY_Z;
        player.action = 'jump';
        result.triggeredJump = true;
      } else if (input.meleeJustPressed) {
        if (isAirborne || player.z > 0) {
          startAttack(player, 'air_slash', 260);
        } else {
          startAttack(player, 'attack_1', 220);
        }
      } else if (input.rangedJustPressed && player.shootCooldownMs <= 0) {
        player.action = 'shoot';
        player.actionTimerMs = 0;
        player.actionDurationMs = SHOOT_DURATION_MS;
        player.shootCooldownMs = SHOOT_COOLDOWN_MS;
        player.vx = -player.facing * 50;
        player.vy = 0;
        if (player.z > 0) {
          player.vz = Math.max(player.vz, 160);
        }
        result.spawnedProjectiles.push(createEspingardaProjectile(player));
        result.triggeredShot = true;
      } else if (player.z > 0) {
        player.action = 'jump';
      } else if (Math.abs(mx) > 0.05 || Math.abs(my) > 0.05) {
        player.action = 'move';
      } else {
        player.action = 'idle';
      }
    }
  }

  // Integrate X, GroundY, Z
  player.x += player.vx * dtSec;
  player.groundY += player.vy * dtSec;

  if (player.z > 0 || player.vz !== 0) {
    player.z += player.vz * dtSec;
    player.vz -= GRAVITY_Z * dtSec;
    if (player.z <= 0) {
      player.z = 0;
      player.vz = 0;
      if (player.action === 'jump' || player.action === 'air_slash') {
        player.action = 'idle';
        player.actionTimerMs = 0;
      }
    }
  }

  const clamped = clampToStageBounds(player.x, player.groundY, bounds);
  player.x = clamped.x;
  player.groundY = clamped.groundY;

  return result;
}

export function applyDamageToPlayer(
  player: PlayerState,
  damage: number,
  knockbackX: number
): boolean {
  if (player.action === 'dead' || player.invulnTimerMs > 0) {
    return false;
  }

  player.hp = Math.max(0, player.hp - damage);
  player.activeAttack = null;
  player.comboBuffered = false;
  player.vx = knockbackX;
  player.vy = 0;

  if (player.hp <= 0) {
    player.action = 'dead';
    player.actionTimerMs = 0;
    return true;
  }

  player.action = 'hurt';
  player.actionTimerMs = 0;
  player.actionDurationMs = HURT_DURATION_MS;
  player.invulnTimerMs = HURT_IFRAMES_MS;
  return true;
}
