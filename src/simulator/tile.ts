export interface Tile {
  x: number;
  y: number;
}

export interface TileBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function isWithinBounds(bounds: TileBounds, tile: Tile): boolean {
  return tile.x >= bounds.minX && tile.x <= bounds.maxX && tile.y >= bounds.minY && tile.y <= bounds.maxY;
}

export function sameTile(a: Tile, b: Tile): boolean {
  return a.x === b.x && a.y === b.y;
}

export function footprint(southWest: Tile, size: number): Tile[] {
  const tiles: Tile[] = [];
  for (let dx = 0; dx < size; dx++) {
    for (let dy = 0; dy < size; dy++) {
      tiles.push({ x: southWest.x + dx, y: southWest.y + dy });
    }
  }
  return tiles;
}

export function enteredTiles(from: Tile, to: Tile, size: number): Tile[] {
  const previous = footprint(from, size);
  return footprint(to, size).filter((tile) => !previous.some((old) => sameTile(old, tile)));
}

export function chebyshevDistance(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
