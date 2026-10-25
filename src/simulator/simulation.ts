import { isInMeleeRange, isWithinAggressionRange, nearestMeleeTile } from './combat';
import { nextFollowStep } from './followStep';
import { createGrid, hasEntityFlag, rangeBounds, setEntityFlags } from './grid';
import { hasLineOfSightToFootprint } from './lineOfSight';
import type { TileGrid, WallEdge } from './grid';
import { planPlayerRoute } from './playerPathing';
import { nextRetreatStep } from './retreat';
import { createRng, randomInt } from './rng';
import type { Rng } from './rng';
import {
  AGGRESSION_RANGE_OVER_MAX_RANGE,
  DEFAULT_WALK_RULES,
  DEFAULT_WANDER_RANGE,
  KNIGHT_RESPAWN_TICKS,
  MAX_RANGE_OVER_WANDER_RANGE,
  RETREAT_INTERACTION_OVER_MAX_RANGE,
} from './rules';
import type { WalkRules } from './rules';
import { chebyshevDistance, enteredTiles, footprint } from './tile';
import type { Tile } from './tile';
import { pickWanderDestination } from './wander';

export type PlayerKind = 'regular' | 'blocker';
export type PlayerSpeed = 1 | 2;
export type CombatMode = 'none' | 'chasing' | 'retreating';

export interface AttackConfig {
  npcIndex: number;
  range: number;
  intervalTicks: number;
}

export interface PlayerSetup {
  tile: Tile;
  kind?: PlayerKind;
  pid?: number;
  route?: Tile[];
  speed?: PlayerSpeed;
  attack?: AttackConfig;
}

export interface NpcSetup {
  spawn: Tile;
  size?: number;
  wanderRange?: number;
  maxRange?: number;
  aggressionRange?: number;
  respawnDelayTicks?: number;
}

export interface SimulationSetup {
  blockedTiles: Tile[];
  walls?: WallEdge[];
  npcs: NpcSetup[];
  players: PlayerSetup[];
  rules?: Partial<WalkRules>;
}

export interface PlayerState {
  id: number;
  pid: number;
  kind: PlayerKind;
  tile: Tile;
  route: Tile[];
  speed: PlayerSpeed;
  attack: AttackConfig | null;
  lastAttackTick: number | null;
}

export interface NpcState {
  index: number;
  spawn: Tile;
  size: number;
  wanderRange: number;
  maxRange: number;
  aggressionRange: number;
  respawnDelayTicks: number;
  tile: Tile;
  destination: Tile | null;
  blockedTicks: number;
  respawnTick: number | null;
  lastMoveTick: number;
  lastAttackTick: number | null;
  lastAttackerId: number | null;
  lastAttackFromOutsideAggression: boolean;
  combatMode: CombatMode;
  recoveringFromCombat: boolean;
}

export interface SimulationState {
  tick: number;
  grid: TileGrid;
  rules: WalkRules;
  rng: Rng;
  players: PlayerState[];
  npcs: NpcState[];
  nextPidShuffleTick: number | null;
  attacksPaused: boolean;
}

export type TickEvent =
  | { tick: number; type: 'wander-started'; npcIndex: number; destination: Tile }
  | { tick: number; type: 'npc-moved'; npcIndex: number; from: Tile; to: Tile }
  | { tick: number; type: 'npc-blocked'; npcIndex: number; at: Tile; wanted: Tile; blockedTicks: number }
  | { tick: number; type: 'npc-arrived'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-path-abandoned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-despawned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-respawned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-attacked'; npcIndex: number; playerId: number; fromOutsideAggression: boolean }
  | { tick: number; type: 'npc-combat-mode'; npcIndex: number; mode: CombatMode }
  | { tick: number; type: 'pids-shuffled' };

export function resolveNpcRanges(npc: NpcSetup): { wanderRange: number; maxRange: number; aggressionRange: number } {
  const wanderRange = npc.wanderRange ?? DEFAULT_WANDER_RANGE;
  const maxRange = npc.maxRange ?? wanderRange + MAX_RANGE_OVER_WANDER_RANGE;
  return { wanderRange, maxRange, aggressionRange: npc.aggressionRange ?? maxRange + AGGRESSION_RANGE_OVER_MAX_RANGE };
}

export function createSimulation(setup: SimulationSetup, seed: number): SimulationState {
  const grid = createGrid(setup.blockedTiles, setup.walls);
  const rules: WalkRules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const rng = createRng(seed);

  const players = setup.players.map<PlayerState>((player, id) => ({
    id,
    pid: player.pid ?? id,
    kind: player.kind ?? 'regular',
    tile: player.tile,
    route: player.route ? [...player.route] : [],
    speed: player.speed ?? 1,
    attack: player.attack ?? null,
    lastAttackTick: null,
  }));
  const npcs = setup.npcs.map<NpcState>((npc, index) => {
    const { wanderRange, maxRange, aggressionRange } = resolveNpcRanges(npc);
    return {
      index,
      spawn: npc.spawn,
      size: npc.size ?? 1,
      wanderRange,
      maxRange,
      aggressionRange,
      respawnDelayTicks: npc.respawnDelayTicks ?? KNIGHT_RESPAWN_TICKS,
      tile: npc.spawn,
      destination: null,
      blockedTicks: 0,
      respawnTick: null,
      lastMoveTick: 0,
      lastAttackTick: null,
      lastAttackerId: null,
      lastAttackFromOutsideAggression: false,
      combatMode: 'none',
      recoveringFromCombat: false,
    };
  });

  for (const player of players) setEntityFlags(grid, [player.tile], true);
  for (const npc of npcs) setEntityFlags(grid, footprint(npc.tile, npc.size), true);

  const state: SimulationState = {
    tick: 0,
    grid,
    rules,
    rng,
    players,
    npcs,
    nextPidShuffleTick: null,
    attacksPaused: false,
  };
  state.nextPidShuffleTick = rules.shufflePids ? scheduleNextPidShuffle(state) : null;
  return state;
}

export function sendPlayerTo(state: SimulationState, playerId: number, clicked: Tile): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return;
  player.route = planPlayerRoute(state.grid, player.tile, clicked);
}

export function setAttacksPaused(state: SimulationState, paused: boolean): void {
  state.attacksPaused = paused;
}

export function isNpcDespawned(npc: NpcState): boolean {
  return npc.respawnTick !== null;
}

export function isNpcInCombat(state: SimulationState, npc: NpcState): boolean {
  return npc.lastAttackTick !== null && state.tick - npc.lastAttackTick < state.rules.combatTimeoutTicks;
}

export function advanceTick(state: SimulationState): TickEvent[] {
  state.tick += 1;
  const events: TickEvent[] = [];
  shufflePidsWhenDue(state, events);
  if (state.rules.playersBeforeNpcs) {
    processPlayers(state, events);
    processNpcs(state, events);
  } else {
    processNpcs(state, events);
    processPlayers(state, events);
  }
  return events;
}

function scheduleNextPidShuffle(state: SimulationState): number {
  const { pidShuffleMinTicks, pidShuffleMaxTicks } = state.rules;
  return state.tick + randomInt(state.rng, pidShuffleMinTicks, pidShuffleMaxTicks);
}

function shufflePidsWhenDue(state: SimulationState, events: TickEvent[]): void {
  if (state.nextPidShuffleTick === null || state.tick < state.nextPidShuffleTick) return;
  const pids = state.players.map((player) => player.pid);
  for (let i = pids.length - 1; i > 0; i--) {
    const j = randomInt(state.rng, 0, i);
    [pids[i], pids[j]] = [pids[j], pids[i]];
  }
  state.players.forEach((player, i) => {
    player.pid = pids[i];
  });
  state.nextPidShuffleTick = scheduleNextPidShuffle(state);
  events.push({ tick: state.tick, type: 'pids-shuffled' });
}

function relocate(grid: TileGrid, from: Tile[], to: Tile[]): void {
  setEntityFlags(grid, from, false);
  setEntityFlags(grid, to, true);
}

function processPlayers(state: SimulationState, events: TickEvent[]): void {
  const inPidOrder = [...state.players].sort((a, b) => a.pid - b.pid);
  for (const player of inPidOrder) {
    walkAlongRoute(state, player);
    if (player.kind === 'blocker') setEntityFlags(state.grid, [player.tile], true);
    attackIfReady(state, player, events);
  }
}

function walkAlongRoute(state: SimulationState, player: PlayerState): void {
  let stepsTaken = 0;
  while (stepsTaken < player.speed && player.route.length > 0) {
    const step = nextFollowStep(state.grid, player.tile, 1, player.route[0]);
    if (step.kind === 'arrived') {
      player.route.shift();
      continue;
    }
    if (step.kind === 'stuck') {
      player.route = [];
      return;
    }
    relocate(state.grid, [player.tile], [step.to]);
    player.tile = step.to;
    stepsTaken += 1;
  }
}

function attackIfReady(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  const attack = player.attack;
  if (!attack || state.attacksPaused) return;
  const npc = state.npcs[attack.npcIndex];
  if (!npc || isNpcDespawned(npc)) return;
  if (chebyshevDistance(player.tile, npc.tile) > attack.range) return;
  if (!hasLineOfSightToFootprint(state.grid, player.tile, npc.tile, npc.size)) return;
  const isOnCooldown = player.lastAttackTick !== null && state.tick - player.lastAttackTick < attack.intervalTicks;
  if (isOnCooldown) return;

  const fromOutsideAggression = !isWithinAggressionRange(npc.spawn, player.tile, npc.maxRange, npc.aggressionRange);
  player.lastAttackTick = state.tick;
  npc.lastAttackTick = state.tick;
  npc.lastAttackerId = player.id;
  npc.lastAttackFromOutsideAggression = fromOutsideAggression;
  events.push({ tick: state.tick, type: 'npc-attacked', npcIndex: npc.index, playerId: player.id, fromOutsideAggression });
}

function processNpcs(state: SimulationState, events: TickEvent[]): void {
  for (const npc of state.npcs) {
    if (isNpcDespawned(npc)) {
      if (state.tick >= (npc.respawnTick ?? 0)) respawn(state, npc, events);
      continue;
    }
    if (isNpcInCombat(state, npc)) {
      reactToCombat(state, npc, events);
      continue;
    }
    setCombatMode(state, npc, 'none', events);
    if (npc.recoveringFromCombat && !hasIdledLongEnough(state, npc)) continue;
    npc.recoveringFromCombat = false;
    rollForWander(state, npc, events);
    moveTowardDestination(state, npc, events);
  }
}

function hasIdledLongEnough(state: SimulationState, npc: NpcState): boolean {
  return state.tick - npc.lastMoveTick >= state.rules.postCombatIdleTicks;
}

function setCombatMode(state: SimulationState, npc: NpcState, mode: CombatMode, events: TickEvent[]): void {
  if (npc.combatMode === mode) return;
  npc.combatMode = mode;
  events.push({ tick: state.tick, type: 'npc-combat-mode', npcIndex: npc.index, mode });
}

function reactToCombat(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  npc.recoveringFromCombat = true;
  npc.destination = null;
  npc.blockedTicks = 0;

  const attacker = state.players.find((player) => player.id === npc.lastAttackerId);
  if (!attacker) return;

  const mode: CombatMode = npc.lastAttackFromOutsideAggression ? 'retreating' : 'chasing';
  setCombatMode(state, npc, mode, events);
  const next = mode === 'chasing' ? nextChaseTile(state, npc, attacker.tile) : nextRetreatTile(state, npc, attacker.tile);
  if (next) tryMoveNpc(state, npc, next, events);
}

function nextChaseTile(state: SimulationState, npc: NpcState, attackerTile: Tile): Tile | null {
  const { grid } = state;
  if (isInMeleeRange(grid, attackerTile, npc.tile, npc.size)) return null;
  const target = nearestMeleeTile(grid, attackerTile, npc.tile);
  if (!target) return null;
  const step = nextFollowStep(grid, npc.tile, npc.size, target, rangeBounds(npc.spawn, npc.maxRange, npc.size));
  return step.kind === 'step' ? step.to : null;
}

function nextRetreatTile(state: SimulationState, npc: NpcState, attackerTile: Tile): Tile | null {
  const retreatInteractionRange = npc.maxRange + RETREAT_INTERACTION_OVER_MAX_RANGE;
  if (chebyshevDistance(attackerTile, npc.spawn) > retreatInteractionRange) return null;
  const { grid } = state;
  return nextRetreatStep(grid, npc.tile, npc.size, attackerTile, rangeBounds(npc.spawn, npc.maxRange, npc.size));
}

function rollForWander(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  const isIdle = npc.destination === null;
  if (!isIdle && !state.rules.rollWhileMoving) return;
  if (npc.wanderRange <= 0) return;
  if (state.rng() >= state.rules.moveChancePerTick) return;

  const destination = pickWanderDestination({
    rng: state.rng,
    current: npc.tile,
    size: npc.size,
    bounds: rangeBounds(npc.spawn, npc.wanderRange, npc.size),
  });
  if (destination === null) return;
  npc.destination = destination;
  events.push({ tick: state.tick, type: 'wander-started', npcIndex: npc.index, destination });
}

function moveTowardDestination(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  if (npc.destination === null) return;
  const step = nextFollowStep(state.grid, npc.tile, npc.size, npc.destination);

  if (step.kind === 'arrived') {
    npc.destination = null;
    events.push({ tick: state.tick, type: 'npc-arrived', npcIndex: npc.index, at: npc.tile });
    return;
  }
  if (step.kind === 'stuck') {
    npc.destination = null;
    events.push({ tick: state.tick, type: 'npc-path-abandoned', npcIndex: npc.index, at: npc.tile });
    return;
  }
  tryMoveNpc(state, npc, step.to, events);
}

function tryMoveNpc(state: SimulationState, npc: NpcState, to: Tile, events: TickEvent[]): void {
  if (hasEntityFlag(state.grid, enteredTiles(npc.tile, to, npc.size))) {
    npc.blockedTicks = isNpcInCombat(state, npc) ? 0 : npc.blockedTicks + 1;
    events.push({
      tick: state.tick,
      type: 'npc-blocked',
      npcIndex: npc.index,
      at: npc.tile,
      wanted: to,
      blockedTicks: npc.blockedTicks,
    });
    if (npc.blockedTicks > state.rules.stuckDespawnTicks) despawn(state, npc, events);
    return;
  }

  const from = npc.tile;
  relocate(state.grid, footprint(from, npc.size), footprint(to, npc.size));
  npc.tile = to;
  npc.blockedTicks = 0;
  npc.lastMoveTick = state.tick;
  events.push({ tick: state.tick, type: 'npc-moved', npcIndex: npc.index, from, to });
}

function despawn(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  setEntityFlags(state.grid, footprint(npc.tile, npc.size), false);
  npc.respawnTick = state.tick + npc.respawnDelayTicks;
  npc.destination = null;
  events.push({ tick: state.tick, type: 'npc-despawned', npcIndex: npc.index, at: npc.tile });
}

function respawn(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  npc.tile = npc.spawn;
  npc.respawnTick = null;
  npc.blockedTicks = 0;
  npc.lastMoveTick = state.tick;
  npc.lastAttackTick = null;
  npc.lastAttackerId = null;
  npc.combatMode = 'none';
  npc.recoveringFromCombat = false;
  setEntityFlags(state.grid, footprint(npc.tile, npc.size), true);
  events.push({ tick: state.tick, type: 'npc-respawned', npcIndex: npc.index, at: npc.tile });
}
