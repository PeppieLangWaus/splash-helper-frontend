export const SERVER_TICK_MS = 600;
export const TICKS_PER_MINUTE = 60_000 / SERVER_TICK_MS;

export const DEFAULT_WANDER_RANGE = 5;
export const MAX_RANGE_OVER_WANDER_RANGE = 2;
export const AGGRESSION_RANGE_OVER_MAX_RANGE = 1;
export const KNIGHT_RESPAWN_TICKS = 50;
export const STUCK_DESPAWN_TICKS = 5 * TICKS_PER_MINUTE;

export const SPLASH_ATTACK_RANGE = 10;
export const SPLASH_ATTACK_INTERVAL_TICKS = 5;
export const COMBAT_TIMEOUT_TICKS = 8;
export const POST_COMBAT_IDLE_TICKS = 8;
export const RETREAT_INTERACTION_OVER_MAX_RANGE = 11;

export const WANDER_CHANCE_COMPOUNDED = 1 - 0.99 ** 30;
export const WANDER_CHANCE_NAIVE = 0.3;

export interface WalkRules {
  moveChancePerTick: number;
  rollWhileMoving: boolean;
  playersBeforeNpcs: boolean;
  stuckDespawnTicks: number;
  combatTimeoutTicks: number;
  postCombatIdleTicks: number;
  shufflePids: boolean;
  pidShuffleMinTicks: number;
  pidShuffleMaxTicks: number;
}

export const DEFAULT_WALK_RULES: WalkRules = {
  moveChancePerTick: WANDER_CHANCE_COMPOUNDED,
  rollWhileMoving: false,
  playersBeforeNpcs: true,
  stuckDespawnTicks: STUCK_DESPAWN_TICKS,
  combatTimeoutTicks: COMBAT_TIMEOUT_TICKS,
  postCombatIdleTicks: POST_COMBAT_IDLE_TICKS,
  shufflePids: true,
  pidShuffleMinTicks: 100,
  pidShuffleMaxTicks: 150,
};
