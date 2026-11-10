import type { Direction, Point } from './facing';
import { stepDirection } from './facing';
import type { NpcState, PlayerState } from './simulation';
import type { Tile } from './tile';

/** The true tile is the end of `path` the moment the tick runs; the model catches up, spending equal time on every step. */
export function pointAlongPath(path: readonly Tile[], progress: number): Point {
  const steps = path.length - 1;
  if (steps <= 0) return { ...path[0] };
  const travelled = Math.min(1, Math.max(0, progress)) * steps;
  const stepIndex = Math.min(steps - 1, Math.floor(travelled));
  const fraction = travelled - stepIndex;
  const from = path[stepIndex];
  const to = path[stepIndex + 1];
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

/** The way the model is walking at `progress`, or null when it has no step to walk this tick. */
export function headingAlongPath(path: readonly Tile[], progress: number): Direction | null {
  const steps = path.length - 1;
  if (steps <= 0) return null;
  const stepIndex = Math.min(steps - 1, Math.floor(Math.min(1, Math.max(0, progress)) * steps));
  return stepDirection(path[stepIndex], path[stepIndex + 1]);
}

export function playerModelPoint(player: PlayerState, progress: number): Point {
  return pointAlongPath(player.tilesThisTick, progress);
}

/** The middle of the NPC's footprint, whose true tile is its south-west corner. */
export function npcModelPoint(npc: NpcState, progress: number): Point {
  const southWest = pointAlongPath(npc.tilesThisTick, progress);
  const offset = (npc.size - 1) / 2;
  return { x: southWest.x + offset, y: southWest.y + offset };
}
