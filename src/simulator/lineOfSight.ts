import { isEdgeBlocked, isInside } from './grid';
import type { TileGrid } from './grid';
import { footprint } from './tile';
import type { Tile } from './tile';

const FIXED_POINT_ONE = 1 << 16;
const FIXED_POINT_HALF = 1 << 15;

function blocksEntry(grid: TileGrid, from: Tile, to: Tile): boolean {
  if (!isInside(grid, from) || !isInside(grid, to)) return true;
  const toIndex = to.y * grid.width + to.x;
  return grid.staticBlocked[toIndex] || isEdgeBlocked(grid, from, to);
}

function tileOfFixedPoint(value: number): number {
  return Math.floor(value / FIXED_POINT_ONE);
}

/**
 * Tile-to-tile line of sight, walking the line one tile along its longer axis with a 16.16
 * fixed-point minor coordinate. Ported from RuneLite's `WorldArea.hasLineOfSightTo`
 * (BSD 2-Clause, Copyright (c) 2018 Woox). Full-tile obstacles and edge walls both block it.
 */
export function hasLineOfSight(grid: TileGrid, from: Tile, to: Tile): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return true;

  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  if (absDx > absDy) {
    const stepX = dx < 0 ? -1 : 1;
    const slope = Math.trunc((dy * FIXED_POINT_ONE) / absDx);
    let fixedY = from.y * FIXED_POINT_ONE + FIXED_POINT_HALF - (dy < 0 ? 1 : 0);
    let x = from.x;
    while (x !== to.x) {
      const previousX = x;
      x += stepX;
      const y = tileOfFixedPoint(fixedY);
      if (blocksEntry(grid, { x: previousX, y }, { x, y })) return false;
      fixedY += slope;
      const nextY = tileOfFixedPoint(fixedY);
      if (nextY !== y && blocksEntry(grid, { x, y }, { x, y: nextY })) return false;
    }
    return true;
  }

  const stepY = dy < 0 ? -1 : 1;
  const slope = Math.trunc((dx * FIXED_POINT_ONE) / absDy);
  let fixedX = from.x * FIXED_POINT_ONE + FIXED_POINT_HALF - (dx < 0 ? 1 : 0);
  let y = from.y;
  while (y !== to.y) {
    const previousY = y;
    y += stepY;
    const x = tileOfFixedPoint(fixedX);
    if (blocksEntry(grid, { x, y: previousY }, { x, y })) return false;
    fixedX += slope;
    const nextX = tileOfFixedPoint(fixedX);
    if (nextX !== x && blocksEntry(grid, { x, y }, { x: nextX, y })) return false;
  }
  return true;
}

export function hasLineOfSightToFootprint(grid: TileGrid, from: Tile, targetSouthWest: Tile, size: number): boolean {
  return footprint(targetSouthWest, size).some((tile) => hasLineOfSight(grid, from, tile));
}
