import { describe, expect, it } from 'vitest';
import {
  applyDamageToPlayer,
  createPlayerState,
  stepPlayerCombat,
} from '../combatEngine';
import { InputState } from '../types';

const idleInput: InputState = {
  moveX: 0,
  moveY: 0,
  meleeJustPressed: false,
  rangedJustPressed: false,
  jumpJustPressed: false,
  dashJustPressed: false,
};

describe('combatEngine', () => {
  it('executes 3-hit Peixeira combo (Light -> Light -> Heavy Finisher with 45ms hit-stop)', () => {
    const player = createPlayerState(200, 400);

    // Start Attack 1
    stepPlayerCombat(player, { ...idleInput, meleeJustPressed: true }, 16);
    expect(player.action).toBe('attack_1');

    // Trigger Attack 1 active hitbox & buffer Attack 2
    stepPlayerCombat(player, idleInput, 70);
    expect(player.activeAttack?.moveId).toBe('peixeira_1');

    stepPlayerCombat(player, { ...idleInput, meleeJustPressed: true }, 50);
    expect(player.comboBuffered).toBe(true);

    // Finish Attack 1 -> transitions to Attack 2
    stepPlayerCombat(player, idleInput, 120);
    expect(player.action).toBe('attack_2');

    // Trigger Attack 2 active hitbox & buffer Attack 3
    stepPlayerCombat(player, idleInput, 70);
    expect(player.activeAttack?.moveId).toBe('peixeira_2');
    stepPlayerCombat(player, { ...idleInput, meleeJustPressed: true }, 50);

    // Finish Attack 2 -> transitions to Attack 3 (Heavy Finisher)
    stepPlayerCombat(player, idleInput, 140);
    expect(player.action).toBe('attack_3');

    // Trigger Attack 3 active hitbox
    stepPlayerCombat(player, idleInput, 110);
    expect(player.activeAttack?.moveId).toBe('peixeira_3');
    expect(player.activeAttack?.isFinisher).toBe(true);
    expect(player.activeAttack?.hitStopMs).toBe(45);
  });

  it('performs Z-axis jump, Air Slash, and lands back at z = 0', () => {
    const player = createPlayerState(200, 400);

    stepPlayerCombat(player, { ...idleInput, jumpJustPressed: true }, 16);
    expect(player.z).toBeGreaterThan(0);
    expect(player.action).toBe('jump');

    // Air slash in mid-air
    stepPlayerCombat(player, { ...idleInput, meleeJustPressed: true }, 50);
    expect(player.action).toBe('air_slash');
    stepPlayerCombat(player, idleInput, 70);
    expect(player.activeAttack?.moveId).toBe('peixeira_air');

    // Step until landed
    for (let i = 0; i < 60; i++) {
      stepPlayerCombat(player, idleInput, 20);
    }
    expect(player.z).toBe(0);
    expect(player.action).toBe('idle');
  });

  it('fires Espingarda projectile and freezes style decay', () => {
    const player = createPlayerState(200, 400);
    const res = stepPlayerCombat(player, { ...idleInput, rangedJustPressed: true }, 16);

    expect(player.action).toBe('shoot');
    expect(res.triggeredShot).toBe(true);
    expect(res.spawnedProjectiles).toHaveLength(1);
    expect(res.spawnedProjectiles[0]?.kind).toBe('espingarda_pellet');
    expect(res.spawnedProjectiles[0]?.freezesStyleDecay).toBe(true);
  });

  it('grants i-frames during Cangaceiro Dash to evade damage', () => {
    const player = createPlayerState(200, 400);
    const res = stepPlayerCombat(player, { ...idleInput, dashJustPressed: true, moveX: 1 }, 16);

    expect(res.triggeredDash).toBe(true);
    expect(player.action).toBe('dash');
    expect(player.invulnTimerMs).toBeGreaterThan(0);

    const tookDamage = applyDamageToPlayer(player, 20, -100);
    expect(tookDamage).toBe(false);
    expect(player.hp).toBe(player.maxHp);
  });
});
