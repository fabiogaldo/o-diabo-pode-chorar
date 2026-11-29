import { createEnemy } from './enemyAI';
import { clampToStageBounds } from './math25d';
import { DEFAULT_STAGE_BOUNDS, EnemyState, EnemyType, StageBounds } from './types';

export interface WaveDefinition {
  waveNumber: number;
  title: string;
  spawns: ReadonlyArray<{ type: EnemyType; side: 'left' | 'right'; groundY: number }>;
}

export const VOLANTE_ENCOUNTER_WAVES: readonly WaveDefinition[] = [
  {
    waveNumber: 1,
    title: 'ONDA 1',
    spawns: [
      { type: 'volante_grunt', side: 'right', groundY: 350 },
      { type: 'volante_grunt', side: 'right', groundY: 445 },
      { type: 'volante_ranged', side: 'right', groundY: 395 },
    ],
  },
  {
    waveNumber: 2,
    title: 'ONDA 2',
    spawns: [
      { type: 'volante_grunt', side: 'left', groundY: 345 },
      { type: 'volante_grunt', side: 'right', groundY: 375 },
      { type: 'volante_grunt', side: 'right', groundY: 455 },
      { type: 'volante_ranged', side: 'left', groundY: 425 },
      { type: 'volante_ranged', side: 'right', groundY: 335 },
    ],
  },
];

export interface WaveManagerState {
  currentWaveIndex: number; // 0-based index into waves
  waveActive: boolean;
  allWavesCompleted: boolean;
  transitionTimerMs: number;
  bannerText: string | null;
  bannerTimerMs: number;
  enemyIdCounter: number;
}

export function createWaveManagerState(): WaveManagerState {
  return {
    currentWaveIndex: 0,
    waveActive: false,
    allWavesCompleted: false,
    transitionTimerMs: 600, // brief delay before Wave 1 starts
    bannerText: null,
    bannerTimerMs: 0,
    enemyIdCounter: 1,
  };
}

export interface WaveStepResult {
  spawnedEnemies: EnemyState[];
  waveStarted: number | null;
  waveCleared: number | null;
  allCompleted: boolean;
}

export function stepWaveManager(
  state: WaveManagerState,
  activeEnemies: readonly EnemyState[],
  viewLeftX: number,
  viewRightX: number,
  dtMs: number,
  waves: readonly WaveDefinition[] = VOLANTE_ENCOUNTER_WAVES,
  bounds: StageBounds = DEFAULT_STAGE_BOUNDS
): WaveStepResult {
  const result: WaveStepResult = {
    spawnedEnemies: [],
    waveStarted: null,
    waveCleared: null,
    allCompleted: false,
  };

  if (state.bannerTimerMs > 0) {
    state.bannerTimerMs = Math.max(0, state.bannerTimerMs - dtMs);
    if (state.bannerTimerMs === 0 && !state.allWavesCompleted) {
      state.bannerText = null;
    }
  }

  if (state.allWavesCompleted) {
    return result;
  }

  if (state.waveActive) {
    const aliveCount = activeEnemies.filter((e) => e.aiState !== 'dead').length;
    if (aliveCount === 0) {
      const finishedWaveNum = waves[state.currentWaveIndex]?.waveNumber ?? state.currentWaveIndex + 1;
      state.waveActive = false;
      state.currentWaveIndex += 1;
      result.waveCleared = finishedWaveNum;

      if (state.currentWaveIndex >= waves.length) {
        state.allWavesCompleted = true;
        state.bannerText = 'ONDA CONCLUÍDA';
        state.bannerTimerMs = 999999;
        result.allCompleted = true;
      } else {
        state.transitionTimerMs = 1500;
        state.bannerText = `ONDA ${finishedWaveNum} LIMPA!`;
        state.bannerTimerMs = 1300;
      }
    }
    return result;
  }

  // Waiting to spawn next wave
  state.transitionTimerMs -= dtMs;
  if (state.transitionTimerMs <= 0) {
    const waveDef = waves[state.currentWaveIndex];
    if (!waveDef) {
      state.allWavesCompleted = true;
      result.allCompleted = true;
      return result;
    }

    state.waveActive = true;
    state.bannerText = waveDef.title;
    state.bannerTimerMs = 2000;
    result.waveStarted = waveDef.waveNumber;

    waveDef.spawns.forEach((spawn, idx) => {
      const offset = 36 + idx * 28;
      const rawX =
        spawn.side === 'left'
          ? Math.max(bounds.minX, viewLeftX - offset)
          : Math.min(bounds.maxX, viewRightX + offset);
      const clamped = clampToStageBounds(rawX, spawn.groundY, bounds);
      const enemy = createEnemy(
        `volante_${state.enemyIdCounter++}`,
        spawn.type,
        clamped.x,
        clamped.groundY
      );
      result.spawnedEnemies.push(enemy);
    });
  }

  return result;
}
