import { predictPath } from './followStep';
import type { NpcState, PlayerState, SimulationState } from './simulation';
import { isNpcDespawned, isNpcInCombat } from './simulation';
import type { Tile } from './tile';

export interface Point {
  x: number;
  y: number;
}

/** A heading in tile space, where +y is north. Not necessarily unit length. */
export interface Direction {
  dx: number;
  dy: number;
}

export const DEFAULT_FACING: Direction = { dx: 0, dy: -1 };

export function stepDirection(from: Tile, to: Tile): Direction {
  return { dx: Math.sign(to.x - from.x), dy: Math.sign(to.y - from.y) };
}

function directionBetween(from: Point, to: Point): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return dx === 0 && dy === 0 ? null : { dx, dy };
}

/** The middle of an NPC's footprint, whose tile is its south-west corner. */
export function npcCentre(npc: NpcState): Point {
  const offset = (npc.size - 1) / 2;
  return { x: npc.tile.x + offset, y: npc.tile.y + offset };
}

function doorPoint(player: PlayerState): Point | null {
  const target = player.pendingDoor?.target;
  if (!target) return null;
  if (target.kind === 'diagonal') return target.tile;
  const { x, y, side } = target.door;
  return side === 'north' ? { x, y: y + 0.5 } : { x: x + 0.5, y };
}

function targetedNpcIndex(player: PlayerState): number | null {
  return player.pendingStrike?.npcIndex ?? player.attack?.npcIndex ?? null;
}

function playerTargetPoint(state: SimulationState, player: PlayerState): Point | null {
  const npcIndex = targetedNpcIndex(player);
  const npc = npcIndex === null ? undefined : state.npcs[npcIndex];
  if (npc && !isNpcDespawned(npc)) return npcCentre(npc);
  return doorPoint(player);
}

function npcTargetPoint(state: SimulationState, npc: NpcState): Point | null {
  const targetId = isNpcInCombat(state, npc) && npc.lastAttackerId !== null ? npc.lastAttackerId : npc.targetPlayerId;
  return state.players.find((player) => player.id === targetId)?.tile ?? null;
}

/** What the player faces now: its target if it has one, else the next step of its route, else the way it last moved. */
export function playerFacing(state: SimulationState, player: PlayerState): Direction {
  const targetPoint = playerTargetPoint(state, player);
  const towardTarget = targetPoint && directionBetween(player.tile, targetPoint);
  if (towardTarget) return towardTarget;
  const [nextStep] = predictPath(state.grid, player.tile, 1, player.route, { opensDoors: true });
  return (nextStep && stepDirection(player.tile, nextStep)) ?? player.facing ?? DEFAULT_FACING;
}

/** `nextStep` is where the NPC walks next, which only the caller's movement options can predict. */
export function npcFacing(state: SimulationState, npc: NpcState, nextStep: Tile | undefined): Direction {
  const targetPoint = npcTargetPoint(state, npc);
  const towardTarget = targetPoint && directionBetween(npcCentre(npc), targetPoint);
  if (towardTarget) return towardTarget;
  return (nextStep && stepDirection(npc.tile, nextStep)) ?? npc.facing ?? DEFAULT_FACING;
}

/** Keeps a creature facing its target after the target is gone, as the game does. */
export function rememberTargetFacing(state: SimulationState): void {
  for (const player of state.players) {
    const targetPoint = playerTargetPoint(state, player);
    const towardTarget = targetPoint && directionBetween(player.tile, targetPoint);
    if (towardTarget) player.facing = towardTarget;
  }
  for (const npc of state.npcs) {
    if (isNpcDespawned(npc)) continue;
    const targetPoint = npcTargetPoint(state, npc);
    const towardTarget = targetPoint && directionBetween(npcCentre(npc), targetPoint);
    if (towardTarget) npc.facing = towardTarget;
  }
}
