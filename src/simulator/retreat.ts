import { canStepThroughTerrain } from './followStep';
import type { TileGrid } from './grid';
import type { Tile, TileBounds } from './tile';

export function retreatDirection(from: Tile, awayFrom: Tile): Tile {
  const x = Math.sign(from.x - awayFrom.x);
  const y = Math.sign(from.y - awayFrom.y);
  return x === 0 && y === 0 ? { x: -1, y: -1 } : { x, y };
}

function leavesBoundsFurther(bounds: TileBounds, from: Tile, size: number, dx: number, dy: number): boolean {
  const northEastX = from.x + size - 1;
  const northEastY = from.y + size - 1;
  return (
    (dx > 0 && northEastX + dx > bounds.maxX) ||
    (dx < 0 && from.x + dx < bounds.minX) ||
    (dy > 0 && northEastY + dy > bounds.maxY) ||
    (dy < 0 && from.y + dy < bounds.minY)
  );
}

function directionBackIntoBounds(bounds: TileBounds, from: Tile, size: number): Tile {
  const toward = (position: number, min: number, max: number) => (position < min ? 1 : position + size - 1 > max ? -1 : 0);
  return { x: toward(from.x, bounds.minX, bounds.maxX), y: toward(from.y, bounds.minY, bounds.maxY) };
}

export function nextRetreatStep(
  grid: TileGrid,
  from: Tile,
  size: number,
  awayFrom: Tile,
  bounds: TileBounds,
): Tile | null {
  const away = retreatDirection(from, awayFrom);
  const backIntoBounds = directionBackIntoBounds(bounds, from, size);
  const direction = { x: away.x || backIntoBounds.x, y: away.y || backIntoBounds.y };
  const attempts: Array<[number, number]> = [[direction.x, direction.y]];
  if (direction.x !== 0 && direction.y !== 0) attempts.push([direction.x, 0], [0, direction.y]);

  for (const [dx, dy] of attempts) {
    if (!leavesBoundsFurther(bounds, from, size, dx, dy) && canStepThroughTerrain(grid, from, size, dx, dy)) return { x: from.x + dx, y: from.y + dy };
  }
  return null;
}
