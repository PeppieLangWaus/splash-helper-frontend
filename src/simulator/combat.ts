import { isEdgeBlocked, isWalkableTerrain } from './grid';
import type { TileGrid } from './grid';
import { footprint } from './tile';
import type { Tile } from './tile';

const MELEE_SIDES: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function isOrthogonallyAdjacentAcrossOpenEdge(grid: TileGrid, a: Tile, b: Tile): boolean {
  const isAdjacent = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  return isAdjacent && !isEdgeBlocked(grid, a, b);
}

export function isInMeleeRange(grid: TileGrid, attacker: Tile, npcTile: Tile, npcSize: number): boolean {
  return footprint(npcTile, npcSize).some((tile) => isOrthogonallyAdjacentAcrossOpenEdge(grid, tile, attacker));
}

export function nearestMeleeTile(grid: TileGrid, attacker: Tile, from: Tile): Tile | null {
  let best: Tile | null = null;
  let bestSquaredDistance = Infinity;
  for (const [dx, dy] of MELEE_SIDES) {
    const candidate = { x: attacker.x + dx, y: attacker.y + dy };
    if (!isWalkableTerrain(grid, candidate) || isEdgeBlocked(grid, attacker, candidate)) continue;
    const squaredDistance = (candidate.x - from.x) ** 2 + (candidate.y - from.y) ** 2;
    if (squaredDistance < bestSquaredDistance) {
      best = candidate;
      bestSquaredDistance = squaredDistance;
    }
  }
  return best;
}

export function isWithinAggressionRange(spawn: Tile, tile: Tile, maxRange: number, aggressionRange: number): boolean {
  const offsetX = Math.abs(tile.x - spawn.x);
  const offsetY = Math.abs(tile.y - spawn.y);
  return Math.max(offsetX, offsetY) <= aggressionRange && Math.min(offsetX, offsetY) <= maxRange;
}
