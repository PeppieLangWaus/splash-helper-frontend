import type { Tile, TileBounds } from './tile';

export type WallSide = 'east' | 'north';

export interface WallEdge {
  x: number;
  y: number;
  side: WallSide;
}

export interface TileGrid {
  width: number;
  height: number;
  staticBlocked: boolean[];
  wallEast: boolean[];
  wallNorth: boolean[];
  entityBlocked: boolean[];
}

export function createGrid(width: number, height: number, blockedTiles: Tile[], walls: WallEdge[] = []): TileGrid {
  const tileCount = width * height;
  const grid: TileGrid = {
    width,
    height,
    staticBlocked: new Array<boolean>(tileCount).fill(false),
    wallEast: new Array<boolean>(tileCount).fill(false),
    wallNorth: new Array<boolean>(tileCount).fill(false),
    entityBlocked: new Array<boolean>(tileCount).fill(false),
  };
  for (const tile of blockedTiles) {
    if (isInside(grid, tile)) grid.staticBlocked[tileIndex(grid, tile)] = true;
  }
  for (const wall of walls) {
    if (!isInside(grid, wall)) continue;
    const edgesOnSide = wall.side === 'east' ? grid.wallEast : grid.wallNorth;
    edgesOnSide[tileIndex(grid, wall)] = true;
  }
  return grid;
}

export function isInside(grid: TileGrid, tile: Tile): boolean {
  return tile.x >= 0 && tile.y >= 0 && tile.x < grid.width && tile.y < grid.height;
}

export function tileIndex(grid: TileGrid, tile: Tile): number {
  return tile.y * grid.width + tile.x;
}

export function tileAt(grid: TileGrid, index: number): Tile {
  return { x: index % grid.width, y: Math.floor(index / grid.width) };
}

export function rangeBounds(grid: TileGrid, spawn: Tile, range: number, size: number): TileBounds {
  return {
    minX: Math.max(spawn.x - range, 0),
    maxX: Math.min(spawn.x + range + size - 1, grid.width - 1),
    minY: Math.max(spawn.y - range, 0),
    maxY: Math.min(spawn.y + range + size - 1, grid.height - 1),
  };
}

export function isWalkableTerrain(grid: TileGrid, tile: Tile): boolean {
  return isInside(grid, tile) && !grid.staticBlocked[tileIndex(grid, tile)];
}

export function isEdgeBlocked(grid: TileGrid, from: Tile, to: Tile): boolean {
  if (to.x === from.x + 1) return grid.wallEast[tileIndex(grid, from)];
  if (to.x === from.x - 1) return grid.wallEast[tileIndex(grid, to)];
  if (to.y === from.y + 1) return grid.wallNorth[tileIndex(grid, from)];
  return grid.wallNorth[tileIndex(grid, to)];
}

export function setEntityFlags(grid: TileGrid, tiles: Tile[], blocked: boolean): void {
  for (const tile of tiles) {
    if (isInside(grid, tile)) grid.entityBlocked[tileIndex(grid, tile)] = blocked;
  }
}

export function hasEntityFlag(grid: TileGrid, tiles: Tile[]): boolean {
  return tiles.some((tile) => isInside(grid, tile) && grid.entityBlocked[tileIndex(grid, tile)]);
}
