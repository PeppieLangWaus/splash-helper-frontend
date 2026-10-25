import { canStepThroughTerrain } from './followStep';
import type { TileGrid } from './grid';
import type { Tile, TileBounds } from './tile';

export function retreatDirection(from: Tile, awayFrom: Tile): Tile {
  const x = Math.sign(from.x - awayFrom.x);
  const y = Math.sign(from.y - awayFrom.y);
  return x === 0 && y === 0 ? { x: -1, y: -1 } : { x, y };
}

export function nextRetreatStep(
  grid: TileGrid,
  from: Tile,
  size: number,
  awayFrom: Tile,
  bounds: TileBounds,
): Tile | null {
  const direction = retreatDirection(from, awayFrom);
  const attempts: Array<[number, number]> = [[direction.x, direction.y]];
  if (direction.x !== 0 && direction.y !== 0) attempts.push([direction.x, 0], [0, direction.y]);

  for (const [dx, dy] of attempts) {
    if (canStepThroughTerrain(grid, from, size, dx, dy, bounds)) return { x: from.x + dx, y: from.y + dy };
  }
  return null;
}
