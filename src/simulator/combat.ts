import { isEdgeBlocked } from './grid';
import type { TileGrid } from './grid';
import { footprint } from './tile';
import type { Tile } from './tile';

function isOrthogonallyAdjacentAcrossOpenEdge(grid: TileGrid, a: Tile, b: Tile): boolean {
  const isAdjacent = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  return isAdjacent && !isEdgeBlocked(grid, a, b);
}

export function isInMeleeRange(grid: TileGrid, attacker: Tile, npcTile: Tile, npcSize: number): boolean {
  return footprint(npcTile, npcSize).some((tile) => isOrthogonallyAdjacentAcrossOpenEdge(grid, tile, attacker));
}

export function isWithinAggressionRange(spawn: Tile, tile: Tile, maxRange: number, aggressionRange: number): boolean {
  const offsetX = Math.abs(tile.x - spawn.x);
  const offsetY = Math.abs(tile.y - spawn.y);
  return Math.max(offsetX, offsetY) <= aggressionRange && Math.min(offsetX, offsetY) <= maxRange;
}
