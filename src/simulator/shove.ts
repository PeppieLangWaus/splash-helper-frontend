import { canStepThroughTerrain } from './followStep';
import { hasEntityFlag, isEdgeBlocked, isWalkableTerrain } from './grid';
import type { TileGrid } from './grid';
import type { Tile } from './tile';

export interface Push {
  dx: number;
  dy: number;
}

const MELEE_SIDES: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function canBeShovedStraight(grid: TileGrid, from: Tile, push: Push): boolean {
  const destination = { x: from.x + push.dx, y: from.y + push.dy };
  return canStepThroughTerrain(grid, from, 1, push.dx, push.dy) && !hasEntityFlag(grid, [destination]);
}

/**
 * Where a shove sends a target one tile away from the attacker, or null when it cannot move. East and west pushes that
 * meet a blocked tile slip diagonally past it, preferring north when pushed east and south when pushed west; north and
 * south pushes never get past an obstacle.
 */
export function shoveDestination(grid: TileGrid, from: Tile, push: Push): Tile | null {
  if (canBeShovedStraight(grid, from, push)) return { x: from.x + push.dx, y: from.y + push.dy };
  if (push.dy !== 0) return null;

  const sidestepOrder = push.dx > 0 ? [1, -1] : [-1, 1];
  for (const sidestep of sidestepOrder) {
    const beside = { x: from.x, y: from.y + sidestep };
    const destination = { x: from.x + push.dx, y: from.y + sidestep };
    const isOpen =
      canStepThroughTerrain(grid, from, 1, 0, sidestep) &&
      canStepThroughTerrain(grid, beside, 1, push.dx, 0) &&
      !hasEntityFlag(grid, [destination]);
    if (isOpen) return destination;
  }
  return null;
}

/** The free tile beside a one-tile NPC that is closest to `from`, where a melee attacker has to stand. */
export function meleeApproachTile(grid: TileGrid, from: Tile, npcTile: Tile): Tile | null {
  let best: Tile | null = null;
  let bestSquaredDistance = Infinity;
  for (const [dx, dy] of MELEE_SIDES) {
    const candidate = { x: npcTile.x + dx, y: npcTile.y + dy };
    if (!isWalkableTerrain(grid, candidate, true) || isEdgeBlocked(grid, npcTile, candidate, true)) continue;
    const squaredDistance = (candidate.x - from.x) ** 2 + (candidate.y - from.y) ** 2;
    if (squaredDistance < bestSquaredDistance) {
      best = candidate;
      bestSquaredDistance = squaredDistance;
    }
  }
  return best;
}
