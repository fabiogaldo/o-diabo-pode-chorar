import { describe, expect, it } from 'vitest';
import {
  checkBody3DOverlap,
  checkHitbox3DOverlap,
  clampToStageBounds,
  isWithinLaneTolerance,
  projectToScreen,
} from '../math25d';
import { DEFAULT_STAGE_BOUNDS, EntityBody3D, Hitbox3D } from '../types';

describe('math25d', () => {
  it('projects 2.5D coordinates to screen space (screenY = groundY - z)', () => {
    expect(projectToScreen(300, 420, 0)).toEqual({ screenX: 300, screenY: 420 });
    expect(projectToScreen(300, 420, 80)).toEqual({ screenX: 300, screenY: 340 });
  });

  it('validates groundY lane tolerance', () => {
    expect(isWithinLaneTolerance(400, 424, 24)).toBe(true);
    expect(isWithinLaneTolerance(400, 376, 24)).toBe(true);
    expect(isWithinLaneTolerance(400, 425, 24)).toBe(false);
  });

  it('hits when X, groundY lane, and Z all overlap', () => {
    const hitbox: Hitbox3D = {
      x: 200,
      width: 80,
      groundY: 400,
      laneTolerance: 24,
      z: 0,
      height: 64,
    };
    const target: EntityBody3D = {
      x: 260,
      groundY: 415,
      z: 10,
      halfWidth: 20,
      height: 60,
    };

    expect(checkHitbox3DOverlap(hitbox, target)).toBe(true);
  });

  it('misses when target is outside groundY lane tolerance even if X and Z overlap', () => {
    const hitbox: Hitbox3D = {
      x: 200,
      width: 80,
      groundY: 400,
      laneTolerance: 24,
      z: 0,
      height: 64,
    };
    const target: EntityBody3D = {
      x: 240,
      groundY: 430, // 30px away > 24px tolerance
      z: 0,
      halfWidth: 20,
      height: 60,
    };

    expect(checkHitbox3DOverlap(hitbox, target)).toBe(false);
  });

  it('misses when target jumps above Z hitbox height', () => {
    const hitbox: Hitbox3D = {
      x: 200,
      width: 80,
      groundY: 400,
      laneTolerance: 24,
      z: 0,
      height: 50,
    };
    const target: EntityBody3D = {
      x: 240,
      groundY: 400,
      z: 75, // jumping above ground swing
      halfWidth: 20,
      height: 60,
    };

    expect(checkHitbox3DOverlap(hitbox, target)).toBe(false);
  });

  it('checks 3D body overlap for projectiles', () => {
    const bullet: EntityBody3D = { x: 300, groundY: 400, z: 30, halfWidth: 12, height: 20 };
    const enemySameLane: EntityBody3D = { x: 310, groundY: 410, z: 0, halfWidth: 20, height: 60 };
    const enemyOtherLane: EntityBody3D = { x: 310, groundY: 440, z: 0, halfWidth: 20, height: 60 };

    expect(checkBody3DOverlap(bullet, enemySameLane, 24)).toBe(true);
    expect(checkBody3DOverlap(bullet, enemyOtherLane, 24)).toBe(false);
  });

  it('clamps coordinates to stage bounds', () => {
    expect(clampToStageBounds(-50, 100, DEFAULT_STAGE_BOUNDS)).toEqual({
      x: DEFAULT_STAGE_BOUNDS.minX,
      groundY: DEFAULT_STAGE_BOUNDS.minGroundY,
    });
    expect(clampToStageBounds(9999, 9999, DEFAULT_STAGE_BOUNDS)).toEqual({
      x: DEFAULT_STAGE_BOUNDS.maxX,
      groundY: DEFAULT_STAGE_BOUNDS.maxGroundY,
    });
  });
});
