export type Facing = 1 | -1;

export type WeaponType = 'peixeira' | 'espingarda';

export type MoveId =
  | 'peixeira_1'
  | 'peixeira_2'
  | 'peixeira_3'
  | 'peixeira_air'
  | 'espingarda_shot';

export type StyleRankTier = 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';

export interface StyleRankDefinition {
  tier: StyleRankTier;
  label: string;
  minPoints: number;
}

export interface StyleState {
  points: number;
  maxPoints: number;
  tier: StyleRankTier;
  highestTier: StyleRankTier;
  decayTimerMs: number;
  decayFreezeMs: number;
  lastWeapon: WeaponType | null;
  lastMove: MoveId | null;
  consecutiveSameMove: number;
  totalScore: number;
}

export interface Hitbox3D {
  x: number;
  width: number;
  groundY: number;
  laneTolerance: number;
  z: number;
  height: number;
}

export interface EntityBody3D {
  x: number;
  groundY: number;
  z: number;
  halfWidth: number;
  height: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  meleeJustPressed: boolean;
  rangedJustPressed: boolean;
  jumpJustPressed: boolean;
  dashJustPressed: boolean;
}

export type PlayerActionState =
  | 'idle'
  | 'move'
  | 'jump'
  | 'dash'
  | 'attack_1'
  | 'attack_2'
  | 'attack_3'
  | 'air_slash'
  | 'shoot'
  | 'hurt'
  | 'dead';

export interface AttackBoxEvent {
  id: number;
  ownerId: string;
  ownerTeam: 'player' | 'enemy';
  moveId: MoveId | 'enemy_melee' | 'boss_saber' | 'boss_stomp';
  weapon: WeaponType | 'enemy';
  hitbox: Hitbox3D;
  damage: number;
  knockbackX: number;
  knockbackZ: number;
  staggerMs: number;
  hitStopMs: number;
  screenShake: number;
  isFinisher: boolean;
  freezesStyleDecay: boolean;
}

export interface Projectile {
  id: number;
  ownerId: string;
  ownerTeam: 'player' | 'enemy';
  kind: 'espingarda_pellet' | 'rifle_shot' | 'revolver_shot';
  x: number;
  groundY: number;
  z: number;
  vx: number;
  vy: number;
  laneTolerance: number;
  halfWidth: number;
  height: number;
  damage: number;
  staggerMs: number;
  knockbackX: number;
  knockbackZ: number;
  lifetimeMs: number;
  active: boolean;
  freezesStyleDecay: boolean;
}

export interface PlayerState {
  id: 'lampiao';
  x: number;
  groundY: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  halfWidth: number;
  height: number;
  action: PlayerActionState;
  actionTimerMs: number;
  actionDurationMs: number;
  comboBuffered: boolean;
  attackSpawned: boolean;
  invulnTimerMs: number;
  dashCooldownMs: number;
  shootCooldownMs: number;
  attackIdCounter: number;
  activeAttack: AttackBoxEvent | null;
}

export type EnemyType = 'volante_grunt' | 'volante_ranged' | 'boss_coronel' | 'training_dummy';

export type EnemyAIState =
  | 'idle'
  | 'chase'
  | 'reposition'
  | 'telegraph'
  | 'attack'
  | 'recover'
  | 'hurt'
  | 'dead';

export type BossPattern = 'saber_rush' | 'revolver_spread' | 'stomp_shockwave';

export interface EnemyState {
  id: string;
  type: EnemyType;
  x: number;
  groundY: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: Facing;
  hp: number;
  maxHp: number;
  halfWidth: number;
  height: number;
  aiState: EnemyAIState;
  stateTimerMs: number;
  telegraphDurationMs: number;
  attackCooldownMs: number;
  attackSpawned: boolean;
  lastHitAttackId: number;
  hurtFlashMs: number;
  bossPattern: BossPattern;
  bossPatternIndex: number;
}

export interface StageBounds {
  minX: number;
  maxX: number;
  minGroundY: number;
  maxGroundY: number;
}

export interface WaveEnemySpawn {
  type: EnemyType;
  x: number;
  groundY: number;
}

export interface WaveZoneConfig {
  id: number;
  triggerX: number;
  lockMinX: number;
  lockMaxX: number;
  isBossWave: boolean;
  spawns: WaveEnemySpawn[];
}

export type StageOutcome = 'playing' | 'victory' | 'defeat';

export const DEFAULT_STAGE_BOUNDS: StageBounds = {
  minX: 40,
  maxX: 3160,
  minGroundY: 290,
  maxGroundY: 500,
};

export const DEFAULT_LANE_TOLERANCE = 24;
export const GRAVITY_Z = 1650; // px/s^2
