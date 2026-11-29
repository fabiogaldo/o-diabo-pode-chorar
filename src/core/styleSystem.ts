import { MoveId, StyleRankDefinition, StyleRankTier, StyleState, WeaponType } from './types';

export const STYLE_RANKS: readonly StyleRankDefinition[] = [
  { tier: 'D', label: 'Desejado', minPoints: 0 },
  { tier: 'C', label: 'Cabra da Peste', minPoints: 100 },
  { tier: 'B', label: 'Bandoleiro', minPoints: 220 },
  { tier: 'A', label: 'Arretado', minPoints: 360 },
  { tier: 'S', label: 'Senhor do Sertão', minPoints: 520 },
  { tier: 'SS', label: 'Sertão Sangrento', minPoints: 680 },
  { tier: 'SSS', label: 'O Diabo Pode Chorar', minPoints: 850 },
];

export const MAX_STYLE_POINTS = 1000;
export const STYLE_DECAY_DELAY_MS = 3500;
export const STYLE_DECAY_RATE_PER_SEC = 55;
export const ESPINGARDA_DECAY_FREEZE_MS = 1600;

const TIER_ORDER: readonly StyleRankTier[] = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];

const MOVE_BASE_POINTS: Record<MoveId, number> = {
  peixeira_1: 35,
  peixeira_2: 45,
  peixeira_3: 75,
  peixeira_air: 50,
  espingarda_shot: 30,
};

export function createStyleState(): StyleState {
  return {
    points: 0,
    maxPoints: MAX_STYLE_POINTS,
    tier: 'D',
    highestTier: 'D',
    decayTimerMs: 0,
    decayFreezeMs: 0,
    lastWeapon: null,
    lastMove: null,
    consecutiveSameMove: 0,
    totalScore: 0,
  };
}

export function getRankDefinition(tier: StyleRankTier): StyleRankDefinition {
  const found = STYLE_RANKS.find((r) => r.tier === tier);
  return found ?? STYLE_RANKS[0]!;
}

export function computeTierForPoints(points: number): StyleRankTier {
  let result: StyleRankTier = 'D';
  for (const rank of STYLE_RANKS) {
    if (points >= rank.minPoints) {
      result = rank.tier;
    }
  }
  return result;
}

function tierIndex(tier: StyleRankTier): number {
  return TIER_ORDER.indexOf(tier);
}

export interface StyleHitResult {
  pointsAdded: number;
  weaponSwitchBonus: boolean;
  rankedUp: boolean;
  newTier: StyleRankTier;
}

/**
 * Registers a landed player hit, applying weapon-switch bonuses and anti-spam
 * diminishing returns for repeating the exact same move consecutively.
 */
export function registerStyleHit(
  state: StyleState,
  moveId: MoveId,
  weapon: WeaponType,
  freezesDecay: boolean = false
): StyleHitResult {
  const prevTier = state.tier;
  const base = MOVE_BASE_POINTS[moveId];

  const weaponSwitchBonus = state.lastWeapon !== null && state.lastWeapon !== weapon;

  if (state.lastMove === moveId) {
    state.consecutiveSameMove += 1;
  } else {
    state.consecutiveSameMove = 0;
  }

  let spamMultiplier = 1;
  if (state.consecutiveSameMove === 1) {
    spamMultiplier = 0.65;
  } else if (state.consecutiveSameMove === 2) {
    spamMultiplier = 0.35;
  } else if (state.consecutiveSameMove >= 3) {
    spamMultiplier = 0.15;
  }

  const switchBonusPoints = weaponSwitchBonus ? 40 : 0;
  const pointsAdded = Math.round(base * spamMultiplier + switchBonusPoints);

  state.points = Math.min(state.maxPoints, state.points + pointsAdded);
  state.tier = computeTierForPoints(state.points);

  if (tierIndex(state.tier) > tierIndex(state.highestTier)) {
    state.highestTier = state.tier;
  }

  // Score scales with current Style Rank multiplier
  const rankMultiplier = 1 + tierIndex(state.tier) * 0.25;
  state.totalScore += Math.round(pointsAdded * 10 * rankMultiplier);

  state.lastWeapon = weapon;
  state.lastMove = moveId;
  state.decayTimerMs = 0;

  if (freezesDecay) {
    state.decayFreezeMs = Math.max(state.decayFreezeMs, ESPINGARDA_DECAY_FREEZE_MS);
  }

  return {
    pointsAdded,
    weaponSwitchBonus,
    rankedUp: tierIndex(state.tier) > tierIndex(prevTier),
    newTier: state.tier,
  };
}

/**
 * Freezes style decay (e.g., when firing Espingarda) without requiring a hit.
 */
export function freezeStyleDecay(state: StyleState, durationMs: number = ESPINGARDA_DECAY_FREEZE_MS): void {
  state.decayFreezeMs = Math.max(state.decayFreezeMs, durationMs);
  state.decayTimerMs = 0;
}

/**
 * Drops Style Rank by 1 tier when Lampião takes damage.
 */
export function penalizeStyleOnDamage(state: StyleState): { rankedDown: boolean; newTier: StyleRankTier } {
  const idx = tierIndex(state.tier);
  if (idx <= 0) {
    state.points = Math.max(0, state.points - 30);
    state.tier = 'D';
    state.decayTimerMs = 0;
    return { rankedDown: false, newTier: 'D' };
  }

  const targetTier = TIER_ORDER[idx - 1] ?? 'D';
  const targetDef = getRankDefinition(targetTier);
  state.points = targetDef.minPoints + 15;
  state.tier = targetTier;
  state.decayTimerMs = 0;
  return { rankedDown: true, newTier: targetTier };
}

/**
 * Advances style decay timers on each simulation tick.
 */
export function stepStyleSystem(state: StyleState, dtMs: number): void {
  if (state.points <= 0) {
    state.points = 0;
    state.tier = 'D';
    return;
  }

  if (state.decayFreezeMs > 0) {
    state.decayFreezeMs = Math.max(0, state.decayFreezeMs - dtMs);
    return;
  }

  state.decayTimerMs += dtMs;
  if (state.decayTimerMs >= STYLE_DECAY_DELAY_MS) {
    const decayAmount = (STYLE_DECAY_RATE_PER_SEC * dtMs) / 1000;
    state.points = Math.max(0, state.points - decayAmount);
    state.tier = computeTierForPoints(state.points);
  }
}
