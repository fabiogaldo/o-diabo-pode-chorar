import { describe, expect, it } from 'vitest';
import {
  createStyleState,
  freezeStyleDecay,
  getRankDefinition,
  penalizeStyleOnDamage,
  registerStyleHit,
  stepStyleSystem,
  STYLE_DECAY_DELAY_MS,
} from '../styleSystem';

describe('styleSystem', () => {
  it('starts at D (Desejado) and transitions through C -> B -> A -> S -> SS -> SSS', () => {
    const style = createStyleState();
    expect(style.tier).toBe('D');
    expect(getRankDefinition(style.tier).label).toBe('Desejado');

    // Alternate weapons and combo moves to climb all the way to SSS
    const sequence: Array<['peixeira_1' | 'peixeira_2' | 'peixeira_3' | 'espingarda_shot', 'peixeira' | 'espingarda']> = [
      ['peixeira_1', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
      ['peixeira_2', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
      ['peixeira_3', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
      ['peixeira_1', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
      ['peixeira_2', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
      ['peixeira_3', 'peixeira'],
      ['espingarda_shot', 'espingarda'],
    ];

    const seenTiers = new Set<string>([style.tier]);
    for (const [move, weapon] of sequence) {
      registerStyleHit(style, move, weapon, weapon === 'espingarda');
      seenTiers.add(style.tier);
    }

    expect(style.tier).toBe('SSS');
    expect(style.highestTier).toBe('SSS');
    expect(getRankDefinition('SSS').label).toBe('O Diabo Pode Chorar');
    expect(seenTiers.has('C')).toBe(true);
    expect(seenTiers.has('B')).toBe(true);
    expect(seenTiers.has('A')).toBe(true);
    expect(seenTiers.has('S')).toBe(true);
    expect(seenTiers.has('SS')).toBe(true);
    expect(seenTiers.has('SSS')).toBe(true);
  });

  it('grants weapon-switch bonus when alternating Peixeira and Espingarda', () => {
    const style = createStyleState();
    const first = registerStyleHit(style, 'peixeira_1', 'peixeira');
    expect(first.weaponSwitchBonus).toBe(false);

    const switched = registerStyleHit(style, 'espingarda_shot', 'espingarda', true);
    expect(switched.weaponSwitchBonus).toBe(true);
    expect(switched.pointsAdded).toBeGreaterThan(30);
  });

  it('applies diminishing returns when repeating the exact same move consecutively', () => {
    const style = createStyleState();
    const h1 = registerStyleHit(style, 'peixeira_1', 'peixeira');
    const h2 = registerStyleHit(style, 'peixeira_1', 'peixeira');
    const h3 = registerStyleHit(style, 'peixeira_1', 'peixeira');

    expect(h2.pointsAdded).toBeLessThan(h1.pointsAdded);
    expect(h3.pointsAdded).toBeLessThan(h2.pointsAdded);
  });

  it('drops Style Rank by 1 tier when taking damage', () => {
    const style = createStyleState();
    style.points = 400;
    style.tier = 'A';

    const penalty = penalizeStyleOnDamage(style);
    expect(penalty.rankedDown).toBe(true);
    expect(penalty.newTier).toBe('B');
    expect(style.tier).toBe('B');
  });

  it('decays passively after 3.5 seconds without hits, unless frozen by Espingarda', () => {
    const style = createStyleState();
    style.points = 150;
    style.tier = 'C';

    // Freeze decay for 1600ms
    freezeStyleDecay(style, 1600);
    stepStyleSystem(style, 1500);
    expect(style.points).toBe(150);

    // Advance past freeze + 3.5s delay
    stepStyleSystem(style, 200); // finishes freeze
    stepStyleSystem(style, STYLE_DECAY_DELAY_MS + 1000);
    expect(style.points).toBeLessThan(150);
  });
});
