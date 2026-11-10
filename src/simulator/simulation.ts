import { sortByTick } from './actionSequence';
import type { NpcAction, PlayerAction } from './actionSequence';
import { isInMeleeRange, isWithinAggressionRange } from './combat';
import { rememberTargetFacing, stepDirection } from './facing';
import type { Direction } from './facing';
import { canStepThroughTerrain, nextFollowStep } from './followStep';
import {
  createGrid,
  diagonalDoorOwner,
  diagonalDoorSideCorners,
  doorReach,
  hasEntityFlag,
  isDiagonalDoorOpen,
  isWalkableTerrain,
  isDoorOpen,
  openDiagonalDoorAt,
  openDoorBetween,
  rangeBounds,
  setDiagonalDoorOpen,
  setDoorOpen,
  setEntityFlags,
  tileKey,
} from './grid';
import { hasLineOfSightToFootprint } from './lineOfSight';
import type { DiagonalDoor, DiagonalWall, Door, DoorTarget, Pillar, TileGrid, WallEdge, WallSide } from './grid';
import { planPathIntoMeleeRange, planPlayerRoute, planRouteToNearestTile } from './playerPathing';
import { nextRetreatStep } from './retreat';
import { meleeApproachTile, shoveDestination } from './shove';
import { createRng, randomInt } from './rng';
import type { SeededRng } from './rng';
import {
  AGGRESSION_RANGE_OVER_MAX_RANGE,
  DEFAULT_WALK_RULES,
  DEFAULT_WANDER_RANGE,
  KNIGHT_RESPAWN_TICKS,
  MAX_RANGE_OVER_WANDER_RANGE,
  RETREAT_INTERACTION_OVER_MAX_RANGE,
  BIND_IMMUNITY_AFTER_STUN_TICKS,
  BINDING_SPELLS,
  SHOVE_ATTACK_TICKS,
  SHOVE_IMMUNITY_TICKS,
  SHOVE_STUN_TICKS,
  SPLASH_ATTACK_INTERVAL_TICKS,
  SPLASH_ATTACK_RANGE,
} from './rules';
import type { BindingSpell, WalkRules } from './rules';
import { chebyshevDistance, enteredTiles, footprint, sameTile } from './tile';
import type { Tile } from './tile';
import { pickWanderDestination } from './wander';

const REPOSITION_RETRY_TICKS = 5;

export type PlayerKind = 'regular' | 'blocker';
export type PlayerSpeed = 1 | 2;

export const DEFAULT_PLAYER_SPEED: PlayerSpeed = 2;
export type ShoveFailure = 'too-large' | 'stunned' | 'despawned';
export type DoorFailure = 'missing' | 'already-open' | 'already-closed' | 'unreachable';
export type BindingFailure = 'despawned' | 'already-frozen' | 'immune';

export interface PendingDoor {
  target: DoorTarget;
  open: boolean;
  startedTick: number;
}

export type PendingStrike =
  | { kind: 'shove'; npcIndex: number }
  | { kind: 'binding'; spell: BindingSpell; npcIndex: number; startedTick: number };
export type AttackKind = 'splash' | 'shove' | BindingSpell;

/** What a player last landed on an NPC, kept for drawing it; `lastAttackTick` says when. */
export interface LandedAttack {
  kind: AttackKind;
  npcIndex: number;
}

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
  swampbark?: boolean;
  showTrueTile?: boolean;
  actions?: PlayerAction[];
  label?: string;
  labelColor?: string;
}

export interface NpcSetup {
  spawn: Tile;
  start?: Tile;
  size?: number;
  wanderRange?: number;
  maxRange?: number;
  aggressionRange?: number;
  respawnDelayTicks?: number;
  targetPlayerId?: number;
  actions?: NpcAction[];
  label?: string;
  labelColor?: string;
  color?: string;
}

export interface TileLabel extends Tile {
  text: string;
  color?: string;
}

export interface SimulationSetup {
  blockedTiles: Tile[];
  walls?: WallEdge[];
  doors?: Door[];
  diagonalWalls?: DiagonalWall[];
  diagonalDoors?: DiagonalDoor[];
  pillars?: Pillar[];
  tileLabels?: TileLabel[];
  npcs: NpcSetup[];
  players: PlayerSetup[];
  rules?: Partial<WalkRules>;
}

export interface PlayerState {
  id: number;
  pid: number;
  kind: PlayerKind;
  tile: Tile;
  tilesThisTick: Tile[];
  queuedStepOff: Tile | null;
  route: Tile[];
  speed: PlayerSpeed;
  attack: AttackConfig | null;
  actions: PlayerAction[];
  nextActionIndex: number;
  attackStartedTick: number;
  swampbark: boolean;
  pendingStrike: PendingStrike | null;
  pendingDoor: PendingDoor | null;
  routeStartTick: number;
  followTarget: Tile | null;
  lastAttackTick: number | null;
  lastAttack: LandedAttack | null;
  nextRepositionTick: number;
  facing: Direction | null;
}

export interface NpcState {
  index: number;
  targetPlayerId: number | null;
  spawn: Tile;
  size: number;
  wanderRange: number;
  maxRange: number;
  aggressionRange: number;
  respawnDelayTicks: number;
  actions: NpcAction[];
  nextActionIndex: number;
  stunnedUntilTick: number;
  shoveImmuneUntilTick: number;
  frozenUntilTick: number;
  frozenBy: BindingSpell | null;
  bindImmuneUntilTick: number;
  tile: Tile;
  tilesThisTick: Tile[];
  destination: Tile | null;
  isWalkingSequencedRoute: boolean;
  unmovedTicks: number;
  respawnTick: number | null;
  lastMoveTick: number;
  lastAttackTick: number | null;
  lastAttackerId: number | null;
  lastAttackFromOutsideAggression: boolean;
  combatMode: CombatMode;
  recoveringFromCombat: boolean;
  facing: Direction | null;
}

export interface SimulationState {
  tick: number;
  grid: TileGrid;
  rules: WalkRules;
  rng: SeededRng;
  players: PlayerState[];
  npcs: NpcState[];
  nextPidShuffleTick: number | null;
  attacksPaused: boolean;
}

export type TickEvent =
  | { tick: number; type: 'wander-started'; npcIndex: number; destination: Tile }
  | { tick: number; type: 'npc-moved'; npcIndex: number; from: Tile; to: Tile }
  | { tick: number; type: 'npc-blocked'; npcIndex: number; at: Tile; wanted: Tile; ticksUntilDespawn: number }
  | { tick: number; type: 'npc-arrived'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-path-abandoned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-despawned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-respawned'; npcIndex: number; at: Tile }
  | { tick: number; type: 'npc-attacked'; npcIndex: number; playerId: number; fromOutsideAggression: boolean }
  | { tick: number; type: 'npc-combat-mode'; npcIndex: number; mode: CombatMode }
  | { tick: number; type: 'player-attack-started'; playerId: number; npcIndex: number }
  | { tick: number; type: 'player-moved'; playerId: number; path: Tile[] }
  | { tick: number; type: 'player-walk-started'; playerId: number; to: Tile; cancelledAttack: boolean }
  | { tick: number; type: 'player-shoved'; playerId: number; npcIndex: number; from: Tile; to: Tile | null }
  | { tick: number; type: 'player-door-toggled'; playerId: number; target: DoorTarget; open: boolean }
  | { tick: number; type: 'player-door-failed'; playerId: number; target: DoorTarget; reason: DoorFailure }
  | { tick: number; type: 'player-bound'; playerId: number; npcIndex: number; spell: BindingSpell; frozenTicks: number }
  | { tick: number; type: 'player-binding-failed'; playerId: number; npcIndex: number; spell: BindingSpell; reason: BindingFailure }
  | { tick: number; type: 'player-shove-failed'; playerId: number; npcIndex: number; reason: ShoveFailure }
  | { tick: number; type: 'npc-walk-started'; npcIndex: number; to: Tile }
  | { tick: number; type: 'npc-action-skipped'; npcIndex: number; to: Tile; reason: 'despawned' | 'in-combat' }
  | { tick: number; type: 'pids-shuffled' };

export function splashAttackOn(npcIndex: number): AttackConfig {
  return { npcIndex, range: SPLASH_ATTACK_RANGE, intervalTicks: SPLASH_ATTACK_INTERVAL_TICKS };
}

export function resolveNpcRanges(npc: NpcSetup): { wanderRange: number; maxRange: number; aggressionRange: number } {
  const wanderRange = npc.wanderRange ?? DEFAULT_WANDER_RANGE;
  const maxRange = npc.maxRange ?? wanderRange + MAX_RANGE_OVER_WANDER_RANGE;
  return { wanderRange, maxRange, aggressionRange: npc.aggressionRange ?? maxRange + AGGRESSION_RANGE_OVER_MAX_RANGE };
}

export function createSimulation(setup: SimulationSetup, seed: number): SimulationState {
  const diagonalWalls = setup.diagonalWalls ?? [];
  const grid = createGrid(
    [...setup.blockedTiles, ...diagonalWalls.filter((wall) => !wall.low)],
    setup.walls,
    setup.doors,
    setup.diagonalDoors,
    diagonalWalls.filter((wall) => wall.low),
    setup.pillars,
  );
  const rules: WalkRules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const rng = createRng(seed);

  const players = setup.players.map<PlayerState>((player, id) => ({
    id,
    pid: player.pid ?? id,
    kind: player.kind ?? 'regular',
    tile: player.tile,
    tilesThisTick: [player.tile],
    queuedStepOff: null,
    route: player.route ? [...player.route] : [],
    speed: player.speed ?? DEFAULT_PLAYER_SPEED,
    attack: player.attack ?? null,
    actions: player.kind === 'blocker' ? [] : sortByTick(player.actions ?? []),
    nextActionIndex: 0,
    attackStartedTick: 0,
    swampbark: player.swampbark ?? false,
    pendingStrike: null,
    pendingDoor: null,
    routeStartTick: 0,
    followTarget: null,
    lastAttackTick: null,
    lastAttack: null,
    nextRepositionTick: 0,
    facing: null,
  }));
  const npcs = setup.npcs.map<NpcState>((npc, index) => {
    const { wanderRange, maxRange, aggressionRange } = resolveNpcRanges(npc);
    return {
      index,
      targetPlayerId: npc.targetPlayerId ?? null,
      spawn: npc.spawn,
      size: npc.size ?? 1,
      wanderRange,
      maxRange,
      aggressionRange,
      respawnDelayTicks: npc.respawnDelayTicks ?? KNIGHT_RESPAWN_TICKS,
      actions: sortByTick(npc.actions ?? []),
      nextActionIndex: 0,
      stunnedUntilTick: 0,
      shoveImmuneUntilTick: 0,
      frozenUntilTick: 0,
      frozenBy: null,
      bindImmuneUntilTick: 0,
      tile: npc.start ?? npc.spawn,
      tilesThisTick: [npc.start ?? npc.spawn],
      destination: null,
      isWalkingSequencedRoute: false,
      unmovedTicks: 0,
      respawnTick: null,
      lastMoveTick: 0,
      lastAttackTick: null,
      lastAttackerId: null,
      lastAttackFromOutsideAggression: false,
      combatMode: 'none',
      recoveringFromCombat: false,
      facing: null,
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

export interface SimulationSnapshot {
  state: Omit<SimulationState, 'rng'>;
  rngState: number;
}

export function snapshotSimulation(state: SimulationState): SimulationSnapshot {
  const { rng, ...rest } = state;
  return { state: structuredClone(rest), rngState: rng.getState() };
}

export function restoreSimulation(snapshot: SimulationSnapshot): SimulationState {
  const rng = createRng(0);
  rng.setState(snapshot.rngState);
  return { ...structuredClone(snapshot.state), rng };
}

export function sendPlayerTo(state: SimulationState, playerId: number, clicked: Tile): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return;
  player.route = planPlayerRoute(state.grid, player.tile, clicked);
  player.followTarget = null;
  player.pendingDoor = null;
}

export function setPlayerSpeed(state: SimulationState, playerId: number, speed: PlayerSpeed): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player) player.speed = speed;
}

export function setAttacksPaused(state: SimulationState, paused: boolean): void {
  state.attacksPaused = paused;
}

export function isNpcDespawned(npc: NpcState): boolean {
  return npc.respawnTick !== null;
}

function wasAttackedRecently(state: SimulationState, npc: NpcState): boolean {
  return npc.lastAttackTick !== null && state.tick - npc.lastAttackTick < state.rules.combatTimeoutTicks;
}

function isAttackerInsideAggressionRange(state: SimulationState, npc: NpcState): boolean {
  const attacker = state.players.find((player) => player.id === npc.lastAttackerId);
  return attacker !== undefined && isWithinAggressionRange(npc.spawn, attacker.tile, npc.maxRange, npc.aggressionRange);
}

function isHoldingAggro(state: SimulationState, npc: NpcState): boolean {
  return npc.lastAttackTick !== null && !npc.lastAttackFromOutsideAggression && isAttackerInsideAggressionRange(state, npc);
}

export function isExemptFromStuckDespawn(npc: NpcState): boolean {
  return npc.wanderRange <= 0 && npc.destination === null;
}

export function ticksUntilStuckDespawn(state: SimulationState, npc: NpcState): number {
  return Math.max(0, state.rules.stuckDespawnTicks - npc.unmovedTicks);
}

export function isNpcInCombat(state: SimulationState, npc: NpcState): boolean {
  return wasAttackedRecently(state, npc) || isHoldingAggro(state, npc);
}

export function advanceTick(state: SimulationState): TickEvent[] {
  state.tick += 1;
  const events: TickEvent[] = [];
  for (const npc of state.npcs) npc.tilesThisTick = [npc.tile];
  shufflePidsWhenDue(state, events);
  if (state.rules.playersBeforeNpcs) {
    processPlayers(state, events);
    processNpcs(state, events);
  } else {
    processNpcs(state, events);
    processPlayers(state, events);
  }
  rememberTargetFacing(state);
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
    player.tilesThisTick = [player.tile];
    if (!completeQueuedStepOff(state, player)) performDueActions(state, player, events);
    pursueDoor(state, player, events);
    repositionToTarget(state, player);
    walkAlongRoute(state, player);
    toggleDoorSteppedOnto(state, player, events);
    if (player.kind === 'blocker') setEntityFlags(state.grid, [player.tile], true);
    attackIfReady(state, player, events);
    strikeIfReady(state, player, events);
    if (player.tilesThisTick.length > 1) events.push({ tick: state.tick, type: 'player-moved', playerId: player.id, path: player.tilesThisTick });
  }
}

function movePlayerTo(state: SimulationState, player: PlayerState, to: Tile): void {
  relocate(state.grid, [player.tile], [to]);
  player.facing = stepDirection(player.tile, to);
  player.tile = to;
  player.tilesThisTick.push(to);
}

function completeQueuedStepOff(state: SimulationState, player: PlayerState): boolean {
  if (!player.queuedStepOff) return false;
  movePlayerTo(state, player, player.queuedStepOff);
  player.queuedStepOff = null;
  return true;
}

function isDoorSequenceRunning(state: SimulationState, player: PlayerState): boolean {
  return player.pendingDoor !== null && state.tick > player.pendingDoor.startedTick;
}

function performDueActions(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  while (!isDoorSequenceRunning(state, player) && player.nextActionIndex < player.actions.length && player.actions[player.nextActionIndex].tick <= state.tick) {
    const action = player.actions[player.nextActionIndex];
    player.nextActionIndex += 1;
    if (action.type === 'attack') startSequencedAttack(state, player, action.npcIndex, events);
    else if (action.type === 'shove') startSequencedStrike(state, player, { kind: 'shove', npcIndex: action.npcIndex }, events);
    else if (action.type === 'binding') {
      const strike: PendingStrike = { kind: 'binding', spell: action.spell, npcIndex: action.npcIndex, startedTick: state.tick };
      startSequencedStrike(state, player, strike, events);
    }
    else if (action.type === 'door' || action.type === 'diagonal-door') startSequencedDoor(state, player, action, events);
    else startSequencedWalk(state, player, action.to, events);
  }
}

function landDueSpellsBeforeInterrupting(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  attackIfReady(state, player, events);
  if (player.pendingStrike?.kind === 'binding') strikeIfReady(state, player, events);
}

function startSequencedAttack(state: SimulationState, player: PlayerState, npcIndex: number, events: TickEvent[]): void {
  if (player.attack || !state.npcs[npcIndex]) return;
  landDueSpellsBeforeInterrupting(state, player, events);
  player.pendingStrike = null;
  player.pendingDoor = null;
  player.attack = splashAttackOn(npcIndex);
  player.attackStartedTick = state.tick;
  player.route = [];
  player.followTarget = null;
  player.nextRepositionTick = 0;
  events.push({ tick: state.tick, type: 'player-attack-started', playerId: player.id, npcIndex });
}

function startSequencedStrike(state: SimulationState, player: PlayerState, strike: PendingStrike, events: TickEvent[]): void {
  if (player.attack || !state.npcs[strike.npcIndex]) return;
  landDueSpellsBeforeInterrupting(state, player, events);
  player.pendingStrike = strike;
  player.pendingDoor = null;
  player.route = [];
  player.followTarget = null;
  player.nextRepositionTick = 0;
}

function startSequencedDoor(
  state: SimulationState,
  player: PlayerState,
  action: Extract<PlayerAction, { type: 'door' | 'diagonal-door' }>,
  events: TickEvent[],
): void {
  landDueSpellsBeforeInterrupting(state, player, events);
  player.attack = null;
  player.pendingStrike = null;
  player.route = [];
  player.followTarget = null;
  const target: DoorTarget = action.type === 'door' ? { kind: 'edge', door: action.door } : { kind: 'diagonal', tile: action.tile };
  player.pendingDoor = { target, open: action.open, startedTick: state.tick };
}

function startSequencedWalk(state: SimulationState, player: PlayerState, to: Tile, events: TickEvent[]): void {
  landDueSpellsBeforeInterrupting(state, player, events);
  player.pendingStrike = null;
  player.pendingDoor = null;
  const cancelledAttack = player.attack !== null;
  player.attack = null;
  player.route = planPlayerRoute(state.grid, player.tile, to);
  player.followTarget = null;
  events.push({ tick: state.tick, type: 'player-walk-started', playerId: player.id, to, cancelledAttack });
}

const DOOR_SIDE_OFFSETS: Record<WallSide, Tile> = { north: { x: 0, y: 1 }, east: { x: 1, y: 0 } };

function doorReachTiles(owner: Tile, side: WallSide): { reachable: Tile[]; behind: Tile } {
  const toward = DOOR_SIDE_OFFSETS[side];
  const along = { x: toward.y, y: toward.x };
  return {
    reachable: [
      owner,
      { x: owner.x + toward.x, y: owner.y + toward.y },
      { x: owner.x + along.x, y: owner.y + along.y },
      { x: owner.x - along.x, y: owner.y - along.y },
    ],
    behind: { x: owner.x - toward.x, y: owner.y - toward.y },
  };
}

interface DoorReach {
  isOpen: boolean;
  owner: Tile;
  reachable: Tile[];
  behind: Tile | null;
}

const ORTHOGONAL_OFFSETS: ReadonlyArray<Tile> = [
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
];

function doorReachOf(grid: TileGrid, target: DoorTarget): DoorReach | null {
  if (target.kind === 'edge') {
    const reach = doorReach(grid, target.door);
    const isOpen = isDoorOpen(grid, target.door);
    if (!reach || isOpen === undefined) return null;
    return { isOpen, owner: reach.owner, ...doorReachTiles(reach.owner, reach.side) };
  }
  const owner = diagonalDoorOwner(grid, target.tile);
  const isOpen = isDiagonalDoorOpen(grid, target.tile);
  if (!owner || isOpen === undefined) return null;
  return {
    isOpen,
    owner,
    reachable: ORTHOGONAL_OFFSETS.map((offset) => ({ x: owner.x + offset.x, y: owner.y + offset.y })),
    behind: null,
  };
}

function setDoorTargetOpen(grid: TileGrid, target: DoorTarget, open: boolean): void {
  if (target.kind === 'edge') setDoorOpen(grid, target.door, open);
  else setDiagonalDoorOpen(grid, target.tile, open);
}

const ALL_NEIGHBOUR_OFFSETS: ReadonlyArray<Tile> = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
];

/**
 * A diagonal door fills a whole tile once it has swung, so a player standing there first steps off, on the same tick the door
 * toggles. Opening steps to the off-line diagonal beside the tile the door swings into, closing to the one away from it.
 */
function stepOffDestination(state: SimulationState, from: Tile, doorTile: Tile, opening: boolean): Tile | null {
  const key = tileKey(doorTile);
  const swungTile = state.grid.diagonalDoorOpenTiles.get(key);
  const orientation = state.grid.diagonalDoorOrientations.get(key);
  if (!swungTile || !orientation) return null;
  const landing = opening ? swungTile : doorTile;
  if (!sameTile(landing, from)) return null;

  const corners = diagonalDoorSideCorners(doorTile, orientation);
  const besideSwungTile = corners.find((corner) => Math.abs(corner.x - swungTile.x) + Math.abs(corner.y - swungTile.y) === 1) ?? corners[0];
  const awayFromSwungTile = corners.find((corner) => corner !== besideSwungTile) ?? corners[1];
  const preferred = opening ? [besideSwungTile, awayFromSwungTile] : [awayFromSwungTile, besideSwungTile];
  const fallback = ALL_NEIGHBOUR_OFFSETS.map((offset) => ({ x: from.x + offset.x, y: from.y + offset.y }));

  return (
    [...preferred, ...fallback].find((tile) => {
      const dx = tile.x - from.x;
      const dy = tile.y - from.y;
      const isNeighbour = Math.max(Math.abs(dx), Math.abs(dy)) === 1;
      return isNeighbour && !sameTile(tile, landing) && isWalkableTerrain(state.grid, tile) && canStepThroughTerrain(state.grid, from, 1, dx, dy);
    }) ?? null
  );
}

function stepOffTileTheDoorWillBlock(state: SimulationState, player: PlayerState, doorTile: Tile, opening: boolean): void {
  const destination = stepOffDestination(state, player.tile, doorTile, opening);
  if (destination) movePlayerTo(state, player, destination);
}

function toggleDoor(state: SimulationState, player: PlayerState, pending: PendingDoor, events: TickEvent[], arrivedByWalking = false): void {
  if (pending.target.kind === 'diagonal') {
    const { tile } = pending.target;
    if (arrivedByWalking) player.queuedStepOff = stepOffDestination(state, player.tile, tile, pending.open);
    else stepOffTileTheDoorWillBlock(state, player, tile, pending.open);
  }
  setDoorTargetOpen(state.grid, pending.target, pending.open);
  events.push({ tick: state.tick, type: 'player-door-toggled', playerId: player.id, target: pending.target, open: pending.open });
  player.pendingDoor = null;
  player.route = [];
}

function pursueDoor(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  const pending = player.pendingDoor;
  if (!pending || state.tick <= pending.startedTick) return;
  const fail = (reason: DoorFailure) => {
    events.push({ tick: state.tick, type: 'player-door-failed', playerId: player.id, target: pending.target, reason });
    player.pendingDoor = null;
  };

  const reach = doorReachOf(state.grid, pending.target);
  if (!reach) return fail('missing');
  if (reach.isOpen === pending.open) return fail(reach.isOpen ? 'already-open' : 'already-closed');

  if (reach.reachable.some((tile) => sameTile(tile, player.tile))) return toggleDoor(state, player, pending, events);
  if (!reach.isOpen && reach.behind && sameTile(reach.behind, player.tile)) {
    toggleDoor(state, player, pending, events);
    player.route = planPlayerRoute(state.grid, player.tile, reach.owner);
    player.routeStartTick = state.tick + 1;
    return;
  }
  if (player.route.length > 0) return;
  const route = planRouteToNearestTile(state.grid, player.tile, (tile) => reach.reachable.some((candidate) => sameTile(candidate, tile)));
  if (route === null) return fail('unreachable');
  player.route = route;
}

/**
 * A player who walks onto the tile a diagonal door is about to fill toggles it on the tick they arrive and stays on that tile, then
 * steps off on the next tick. Orders given meanwhile wait, so the door sequence is never interrupted. A player who was already
 * standing there when the door was clicked steps off on the tick the door toggles instead.
 */
function toggleDoorSteppedOnto(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  const pending = player.pendingDoor;
  if (!pending || pending.target.kind !== 'diagonal' || state.tick <= pending.startedTick) return;
  const doorTile = pending.target.tile;
  const swungTile = state.grid.diagonalDoorOpenTiles.get(tileKey(doorTile));
  const fillTile = pending.open ? swungTile : doorTile;
  const reach = doorReachOf(state.grid, pending.target);
  const isInReach = reach?.reachable.some((tile) => sameTile(tile, player.tile)) ?? false;
  if (fillTile && sameTile(fillTile, player.tile) && isInReach && reach?.isOpen !== pending.open) toggleDoor(state, player, pending, events, true);
}

function canAttackFrom(state: SimulationState, attack: AttackConfig, npc: NpcState, tile: Tile): boolean {
  return chebyshevDistance(tile, npc.tile) <= attack.range && hasLineOfSightToFootprint(state.grid, tile, npc.tile, npc.size);
}

interface PursuitGoal {
  npc: NpcState | undefined;
  isInPosition: (tile: Tile) => boolean;
  destination: (npc: NpcState) => Tile;
}

function pursuitGoal(state: SimulationState, player: PlayerState): PursuitGoal | null {
  const strike = player.pendingStrike;
  if (strike?.kind === 'shove') {
    const npc = state.npcs[strike.npcIndex];
    return {
      npc,
      isInPosition: (tile) => npc !== undefined && isInMeleeRange(state.grid, tile, npc.tile, npc.size),
      destination: (target) => meleeApproachTile(state.grid, player.tile, target.tile) ?? target.tile,
    };
  }
  const attack = strike ? splashAttackOn(strike.npcIndex) : player.attack;
  if (!attack) return null;
  const npc = state.npcs[attack.npcIndex];
  return { npc, isInPosition: (tile) => npc !== undefined && canAttackFrom(state, attack, npc, tile), destination: (target) => target.tile };
}

function repositionToTarget(state: SimulationState, player: PlayerState): void {
  if (player.kind === 'blocker' || state.attacksPaused) return;
  const goal = pursuitGoal(state, player);
  if (!goal) return;
  const isFollowing = player.followTarget !== null && player.route.length > 0;
  if (player.route.length > 0 && !isFollowing) return;

  const { npc } = goal;
  if (!npc || isNpcDespawned(npc) || goal.isInPosition(player.tile)) {
    if (isFollowing) player.route = [];
    player.followTarget = null;
    return;
  }
  if (isFollowing && player.followTarget && sameTile(player.followTarget, npc.tile)) return;
  if (state.tick < player.nextRepositionTick) return;

  player.route = planPlayerRoute(state.grid, player.tile, goal.destination(npc));
  player.followTarget = player.route.length > 0 ? npc.tile : null;
  if (player.route.length === 0) player.nextRepositionTick = state.tick + REPOSITION_RETRY_TICKS;
}

function endPendingStrike(player: PlayerState): void {
  player.pendingStrike = null;
  player.route = [];
  player.followTarget = null;
}

function isOnAttackCooldown(state: SimulationState, player: PlayerState, intervalTicks: number): boolean {
  return player.lastAttackTick !== null && state.tick - player.lastAttackTick < intervalTicks;
}

function strikeIfReady(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  const strike = player.pendingStrike;
  if (strike === null || state.attacksPaused) return;
  const npc = state.npcs[strike.npcIndex];
  if (strike.kind === 'shove') shoveIfReady(state, player, npc, events);
  else castBindingIfReady(state, player, npc, strike, events);
}

function shoveIfReady(state: SimulationState, player: PlayerState, npc: NpcState | undefined, events: TickEvent[]): void {
  const npcIndex = player.pendingStrike?.npcIndex ?? -1;
  const fail = (reason: ShoveFailure) => {
    events.push({ tick: state.tick, type: 'player-shove-failed', playerId: player.id, npcIndex, reason });
    endPendingStrike(player);
  };
  if (!npc || isNpcDespawned(npc)) return fail('despawned');
  if (npc.size > 1) return fail('too-large');
  if (!isInMeleeRange(state.grid, player.tile, npc.tile, npc.size)) return;
  if (isOnAttackCooldown(state, player, SHOVE_ATTACK_TICKS)) return;
  if (state.tick < npc.shoveImmuneUntilTick) return fail('stunned');

  endPendingStrike(player);
  shove(state, player, npc, events);
}

function castBindingIfReady(
  state: SimulationState,
  player: PlayerState,
  npc: NpcState | undefined,
  strike: Extract<PendingStrike, { kind: 'binding' }>,
  events: TickEvent[],
): void {
  const { spell, npcIndex } = strike;
  const fail = (reason: BindingFailure) => {
    events.push({ tick: state.tick, type: 'player-binding-failed', playerId: player.id, npcIndex, spell, reason });
    endPendingStrike(player);
  };
  if (!npc || isNpcDespawned(npc)) return fail('despawned');
  if (state.tick <= strike.startedTick) return;
  if (!canAttackFrom(state, splashAttackOn(npcIndex), npc, player.tile)) return;
  if (isOnAttackCooldown(state, player, SPLASH_ATTACK_INTERVAL_TICKS)) return;
  if (state.tick < npc.frozenUntilTick) return fail('already-frozen');
  if (state.tick >= npc.stunnedUntilTick && state.tick < npc.bindImmuneUntilTick) return fail('immune');

  endPendingStrike(player);
  const { freezeTicks, swampbarkFreezeTicks } = BINDING_SPELLS[spell];
  const frozenTicks = player.swampbark ? swampbarkFreezeTicks : freezeTicks;
  npc.frozenUntilTick = state.tick + frozenTicks;
  npc.frozenBy = spell;
  registerHit(state, player, npc, spell);
  events.push({ tick: state.tick, type: 'player-bound', playerId: player.id, npcIndex, spell, frozenTicks });
}

function registerHit(state: SimulationState, player: PlayerState, npc: NpcState, kind: AttackKind): void {
  player.lastAttackTick = state.tick;
  player.lastAttack = { kind, npcIndex: npc.index };
  npc.lastAttackTick = state.tick;
  npc.lastAttackerId = player.id;
  npc.lastAttackFromOutsideAggression = !isWithinAggressionRange(npc.spawn, player.tile, npc.maxRange, npc.aggressionRange);
}

function shove(state: SimulationState, player: PlayerState, npc: NpcState, events: TickEvent[]): void {
  const from = npc.tile;
  const to = shoveDestination(state.grid, from, { dx: from.x - player.tile.x, dy: from.y - player.tile.y });
  if (to) {
    relocate(state.grid, footprint(from, npc.size), footprint(to, npc.size));
    npc.tile = to;
    npc.tilesThisTick.push(to);
    npc.unmovedTicks = 0;
    npc.lastMoveTick = state.tick;
  }
  npc.stunnedUntilTick = state.tick + SHOVE_STUN_TICKS;
  npc.shoveImmuneUntilTick = state.tick + SHOVE_STUN_TICKS + SHOVE_IMMUNITY_TICKS;
  npc.bindImmuneUntilTick = npc.stunnedUntilTick + BIND_IMMUNITY_AFTER_STUN_TICKS;
  registerHit(state, player, npc, 'shove');
  events.push({ tick: state.tick, type: 'player-shoved', playerId: player.id, npcIndex: npc.index, from, to });
}

export function isNpcStunned(state: SimulationState, npc: NpcState): boolean {
  return state.tick < npc.stunnedUntilTick;
}

export function isNpcFrozen(state: SimulationState, npc: NpcState): boolean {
  return state.tick < npc.frozenUntilTick;
}

function walkAlongRoute(state: SimulationState, player: PlayerState): void {
  if (state.tick < player.routeStartTick) return;
  let stepsTaken = 0;
  while (stepsTaken < player.speed && player.route.length > 0) {
    const step = nextFollowStep(state.grid, player.tile, 1, player.route[0], { opensDoors: true });
    if (step.kind === 'arrived') {
      player.route.shift();
      continue;
    }
    if (step.kind === 'stuck' || step.kind === 'blocked') {
      player.route = [];
      return;
    }
    if (step.to.x === player.tile.x || step.to.y === player.tile.y) {
      openDoorBetween(state.grid, player.tile, step.to);
      openDiagonalDoorAt(state.grid, step.to);
    }
    movePlayerTo(state, player, step.to);
    stepsTaken += 1;
  }
}

function attackIfReady(state: SimulationState, player: PlayerState, events: TickEvent[]): void {
  const attack = player.attack;
  if (!attack || state.attacksPaused || state.tick <= player.attackStartedTick) return;
  const npc = state.npcs[attack.npcIndex];
  if (!npc || isNpcDespawned(npc)) return;
  if (chebyshevDistance(player.tile, npc.tile) > attack.range) return;
  if (!hasLineOfSightToFootprint(state.grid, player.tile, npc.tile, npc.size)) return;
  if (isOnAttackCooldown(state, player, attack.intervalTicks)) return;

  const fromOutsideAggression = !isWithinAggressionRange(npc.spawn, player.tile, npc.maxRange, npc.aggressionRange);
  player.lastAttackTick = state.tick;
  player.lastAttack = { kind: 'splash', npcIndex: npc.index };
  npc.lastAttackTick = state.tick;
  npc.lastAttackerId = player.id;
  npc.lastAttackFromOutsideAggression = fromOutsideAggression;
  events.push({ tick: state.tick, type: 'npc-attacked', npcIndex: npc.index, playerId: player.id, fromOutsideAggression });
}

function processNpcs(state: SimulationState, events: TickEvent[]): void {
  for (const npc of state.npcs) {
    performDueNpcActions(state, npc, events);
    if (isNpcDespawned(npc)) {
      if (state.tick >= (npc.respawnTick ?? 0)) respawn(state, npc, events);
      continue;
    }
    holdAggroOnTargetPlayer(state, npc);
    npc.unmovedTicks = isNpcInCombat(state, npc) || isExemptFromStuckDespawn(npc) ? 0 : npc.unmovedTicks + 1;
    actOnNpc(state, npc, events);
    if (ticksUntilStuckDespawn(state, npc) === 0) despawn(state, npc, events);
  }
}

/**
 * A targeted player counts as hitting the NPC from inside its aggression range every tick, so the NPC chases it like any
 * attacker. Out of that range the NPC drops aggro and wanders again, and it never retreats from its target.
 */
function holdAggroOnTargetPlayer(state: SimulationState, npc: NpcState): void {
  if (npc.targetPlayerId === null) return;
  const target = state.players.find((player) => player.id === npc.targetPlayerId);
  if (!target || !isWithinAggressionRange(npc.spawn, target.tile, npc.maxRange, npc.aggressionRange)) return;
  npc.lastAttackTick = state.tick;
  npc.lastAttackerId = target.id;
  npc.lastAttackFromOutsideAggression = false;
}

function actOnNpc(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  if (isNpcStunned(state, npc) || isNpcFrozen(state, npc)) return;
  if (hasChasedTargetOutOfAggressionRange(state, npc)) loseAggro(npc);
  if (isNpcInCombat(state, npc)) {
    reactToCombat(state, npc, events);
    return;
  }
  setCombatMode(state, npc, 'none', events);
  if (npc.recoveringFromCombat && !hasIdledLongEnough(state, npc)) return;
  npc.recoveringFromCombat = false;
  rollForWander(state, npc, events);
  moveTowardDestination(state, npc, events);
}

function performDueNpcActions(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  while (npc.nextActionIndex < npc.actions.length && npc.actions[npc.nextActionIndex].tick <= state.tick) {
    const { to } = npc.actions[npc.nextActionIndex];
    npc.nextActionIndex += 1;
    const reason = isNpcDespawned(npc) ? 'despawned' : isNpcInCombat(state, npc) ? 'in-combat' : null;
    if (reason) {
      events.push({ tick: state.tick, type: 'npc-action-skipped', npcIndex: npc.index, to, reason });
      continue;
    }
    npc.destination = to;
    npc.isWalkingSequencedRoute = true;
    events.push({ tick: state.tick, type: 'npc-walk-started', npcIndex: npc.index, to });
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

function hasChasedTargetOutOfAggressionRange(state: SimulationState, npc: NpcState): boolean {
  return npc.lastAttackTick !== null && !npc.lastAttackFromOutsideAggression && !isAttackerInsideAggressionRange(state, npc);
}

function loseAggro(npc: NpcState): void {
  npc.lastAttackTick = null;
  npc.lastAttackerId = null;
}

function reactToCombat(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  npc.recoveringFromCombat = true;
  npc.destination = null;

  const attacker = state.players.find((player) => player.id === npc.lastAttackerId);
  if (!attacker) return;

  const mode: CombatMode = npc.lastAttackFromOutsideAggression ? 'retreating' : 'chasing';
  setCombatMode(state, npc, mode, events);
  const next = mode === 'chasing' ? nextChaseTile(state, npc, attacker.tile) : nextRetreatTile(state, npc, attacker.tile);
  if (next) tryMoveNpc(state, npc, next, events);
}

const OBSTACLE_FREE_GRID = createGrid([]);

/**
 * The tile a chasing NPC heads for: the nearest tile beside the target found as if nothing stood in the way (every tile beside the
 * target requested, shortest path wins, ties in the wiki's neighbour order).
 */
export function chaseDestination(npc: NpcState, attackerTile: Tile): Tile | null {
  const bounds = rangeBounds(npc.spawn, npc.aggressionRange, npc.size);
  const path = planPathIntoMeleeRange(OBSTACLE_FREE_GRID, npc.tile, npc.size, attackerTile, bounds);
  return path[path.length - 1] ?? null;
}

/**
 * It walks towards that tile with the simple diagonal-then-straight steps, so walls and obstacles can leave it stuck, and it stops
 * once it stands beside the target as if nothing were in the way, even when a wall separates them.
 */
function nextChaseTile(state: SimulationState, npc: NpcState, attackerTile: Tile): Tile | null {
  const { grid } = state;
  if (isInMeleeRange(OBSTACLE_FREE_GRID, attackerTile, npc.tile, npc.size)) return null;
  const destination = chaseDestination(npc, attackerTile);
  if (!destination) return null;
  const step = nextFollowStep(grid, npc.tile, npc.size, destination, {
    bounds: rangeBounds(npc.spawn, npc.aggressionRange, npc.size),
    isOccupied: (to) => isStepBlockedByEntities(grid, npc.tile, to, npc.size),
  });
  if (step.kind === 'step') return step.to;
  return step.kind === 'blocked' ? step.wanted : null;
}

function nextRetreatTile(state: SimulationState, npc: NpcState, attackerTile: Tile): Tile | null {
  const retreatInteractionRange = npc.maxRange + RETREAT_INTERACTION_OVER_MAX_RANGE;
  if (chebyshevDistance(attackerTile, npc.spawn) > retreatInteractionRange) return null;
  const { grid } = state;
  return nextRetreatStep(grid, npc.tile, npc.size, attackerTile, rangeBounds(npc.spawn, npc.maxRange, npc.size));
}

function rollForWander(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  const isIdle = npc.destination === null;
  if (!isIdle && (npc.isWalkingSequencedRoute || !state.rules.rollWhileMoving)) return;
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
  npc.isWalkingSequencedRoute = false;
  events.push({ tick: state.tick, type: 'wander-started', npcIndex: npc.index, destination });
}

function moveTowardDestination(state: SimulationState, npc: NpcState, events: TickEvent[]): void {
  if (npc.destination === null) return;
  const step = nextFollowStep(state.grid, npc.tile, npc.size, npc.destination, {
    isOccupied: (to) => isStepBlockedByEntities(state.grid, npc.tile, to, npc.size),
  });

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
  if (step.kind === 'blocked') {
    reportBlocked(state, npc, step.wanted, events);
    return;
  }
  tryMoveNpc(state, npc, step.to, events);
}

export function isStepBlockedByEntities(grid: TileGrid, from: Tile, to: Tile, size: number): boolean {
  const entered = enteredTiles(from, to, size);
  if (from.x === to.x || from.y === to.y) return hasEntityFlag(grid, entered);
  const squeezedPast = [...enteredTiles(from, { x: to.x, y: from.y }, size), ...enteredTiles(from, { x: from.x, y: to.y }, size)];
  return hasEntityFlag(grid, [...entered, ...squeezedPast]);
}

function reportBlocked(state: SimulationState, npc: NpcState, wanted: Tile, events: TickEvent[]): void {
  events.push({
    tick: state.tick,
    type: 'npc-blocked',
    npcIndex: npc.index,
    at: npc.tile,
    wanted,
    ticksUntilDespawn: ticksUntilStuckDespawn(state, npc),
  });
}

function tryMoveNpc(state: SimulationState, npc: NpcState, to: Tile, events: TickEvent[]): void {
  if (isStepBlockedByEntities(state.grid, npc.tile, to, npc.size)) {
    reportBlocked(state, npc, to, events);
    return;
  }

  const from = npc.tile;
  relocate(state.grid, footprint(from, npc.size), footprint(to, npc.size));
  npc.facing = stepDirection(from, to);
  npc.tile = to;
  npc.tilesThisTick.push(to);
  npc.unmovedTicks = 0;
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
  npc.tilesThisTick = [npc.spawn];
  npc.respawnTick = null;
  npc.unmovedTicks = 0;
  npc.lastMoveTick = state.tick;
  npc.lastAttackTick = null;
  npc.lastAttackerId = null;
  npc.combatMode = 'none';
  npc.recoveringFromCombat = false;
  setEntityFlags(state.grid, footprint(npc.tile, npc.size), true);
  events.push({ tick: state.tick, type: 'npc-respawned', npcIndex: npc.index, at: npc.tile });
}
