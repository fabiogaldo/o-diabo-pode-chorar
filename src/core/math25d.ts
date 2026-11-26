import { DEFAULT_LANE_TOLERANCE, EntityBody3D, Hitbox3D, StageBounds } from './types';

export interface ScreenPosition {
  screenX: number;
  screenY: number;
}

/**
 * Projects 2.5D world coordinates (x, groundY, z) onto 2D screen coordinates.
 * Depth sorting in Phaser is driven strictly by `groundY`.
 */
export function projectToScreen(x: number, groundY: number, z: number): ScreenPosition {
  return {
    screenX: x,
    screenY: groundY - z,
  };
}

/**
 * Checks whether two entities/hitboxes are within the same 2.5D depth lane.
 */
export function isWithinLaneTolerance(
  groundYA: number,
  groundYB: number,
  laneTolerance: number = DEFAULT_LANE_TOLERANCE
): boolean {
  return Math.abs(groundYA - groundYB) <= laneTolerance;
}

/**
 * Checks 2.5D AABB overlap between an attack Hitbox3D and a target EntityBody3D.
 * An attack hits if and only if:
 * 1. |attacker.groundY - target.groundY| <= laneTolerance
 * 2. X ranges overlap
 * 3. Z elevation ranges overlap
 */
export function checkHitbox3DOverlap(hitbox: Hitbox3D, target: EntityBody3D): boolean {
  if (!isWithinLaneTolerance(hitbox.groundY, target.groundY, hitbox.laneTolerance)) {
    return false;
  }

  const hitMinX = hitbox.x;
  const hitMaxX = hitbox.x + hitbox.width;
  const targetMinX = target.x - target.halfWidth;
  const targetMaxX = target.x + target.halfWidth;

  const overlapX = hitMinX <= targetMaxX && hitMaxX >= targetMinX;
  if (!overlapX) {
    return false;
  }

  const hitMinZ = hitbox.z;
  const hitMaxZ = hitbox.z + hitbox.height;
  const targetMinZ = target.z;
  const targetMaxZ = target.z + target.height;

  return hitMinZ <= targetMaxZ && hitMaxZ >= targetMinZ;
}

/**
 * Checks 2.5D overlap between two centered EntityBody3D volumes (e.g., projectile vs entity).
 */
export function checkBody3DOverlap(
  a: EntityBody3D,
  b: EntityBody3D,
  laneTolerance: number = DEFAULT_LANE_TOLERANCE
): boolean {
  if (!isWithinLaneTolerance(a.groundY, b.groundY, laneTolerance)) {
    return false;
  }

  const overlapX = a.x - a.halfWidth <= b.x + b.halfWidth && a.x + a.halfWidth >= b.x - b.halfWidth;
  if (!overlapX) {
    return false;
  }

  return a.z <= b.z + b.height && a.z + a.height >= b.z;
}

/**
 * Clamps an entity's X and GroundY coordinates to the active stage/arena bounds.
 */
export function clampToStageBounds(
  x: number,
  groundY: number,
  bounds: StageBounds
): { x: number; groundY: number } {
  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, x)),
    groundY: Math.max(bounds.minGroundY, Math.min(bounds.maxGroundY, groundY)),
  };
}
