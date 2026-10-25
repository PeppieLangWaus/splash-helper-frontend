import type { Tile, TileBounds } from './tile';

export type WallSide = 'east' | 'north';

export interface WallEdge {
  x: number;
  y: number;
  side: WallSide;
}

export interface TileGrid {
  blockedTiles: Set<number>;
  wallsEast: Set<number>;
  wallsNorth: Set<number>;
  entityFlags: Set<number>;
}

const COORDINATE_OFFSET = 1 << 15;
const COORDINATE_STRIDE = 1 << 16;

export function tileKey(tile: Tile): number {
  return (tile.x + COORDINATE_OFFSET) * COORDINATE_STRIDE + (tile.y + COORDINATE_OFFSET);
}

export function tileFromKey(key: number): Tile {
  return {
    x: Math.floor(key / COORDINATE_STRIDE) - COORDINATE_OFFSET,
    y: (key % COORDINATE_STRIDE) - COORDINATE_OFFSET,
  };
}

export function createGrid(blockedTiles: Tile[], walls: WallEdge[] = []): TileGrid {
  const grid: TileGrid = {
    blockedTiles: new Set(blockedTiles.map(tileKey)),
    wallsEast: new Set(),
    wallsNorth: new Set(),
    entityFlags: new Set(),
  };
  for (const wall of walls) {
    const edgesOnSide = wall.side === 'east' ? grid.wallsEast : grid.wallsNorth;
    edgesOnSide.add(tileKey(wall));
  }
  return grid;
}

export function rangeBounds(spawn: Tile, range: number, size: number): TileBounds {
  return {
    minX: spawn.x - range,
    maxX: spawn.x + range + size - 1,
    minY: spawn.y - range,
    maxY: spawn.y + range + size - 1,
  };
}

export function isWalkableTerrain(grid: TileGrid, tile: Tile): boolean {
  return !grid.blockedTiles.has(tileKey(tile));
}

export function isEdgeBlocked(grid: TileGrid, from: Tile, to: Tile): boolean {
  if (to.x === from.x + 1) return grid.wallsEast.has(tileKey(from));
  if (to.x === from.x - 1) return grid.wallsEast.has(tileKey(to));
  if (to.y === from.y + 1) return grid.wallsNorth.has(tileKey(from));
  return grid.wallsNorth.has(tileKey(to));
}

export function setEntityFlags(grid: TileGrid, tiles: Tile[], blocked: boolean): void {
  for (const tile of tiles) {
    if (blocked) grid.entityFlags.add(tileKey(tile));
    else grid.entityFlags.delete(tileKey(tile));
  }
}

export function hasEntityFlag(grid: TileGrid, tiles: Tile[]): boolean {
  return tiles.some((tile) => grid.entityFlags.has(tileKey(tile)));
}
