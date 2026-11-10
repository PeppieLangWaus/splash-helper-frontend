import type { Tile, TileBounds } from '../../simulator/tile';
import type { DiagonalDoor, DiagonalWall, Pillar, TileCorner, WallEdge } from '../../simulator/grid';

export const NO_PIXEL = 0;
export const WALL_PIXEL = 1;
export const DOOR_PIXEL = 2;

export type MapPixel = typeof NO_PIXEL | typeof WALL_PIXEL | typeof DOOR_PIXEL;

/** The game's map draws every tile as 4 x 4 pixels. */
export const PIXELS_PER_TILE = 4;

/** Map pixels of a rectangle of tiles, rows running from the north edge down. */
export interface MapPixelGrid {
  bounds: TileBounds;
  pixels: Uint8Array;
}

/** What the map draws, in the simulator's own pieces. */
export interface MapStructures {
  walls: WallEdge[];
  doors: WallEdge[];
  diagonalWalls: DiagonalWall[];
  diagonalDoors: DiagonalDoor[];
  pillars: Pillar[];
}

type TileEdgeName = 'north' | 'south' | 'west' | 'east';

const EDGE_NAMES: ReadonlyArray<TileEdgeName> = ['north', 'south', 'west', 'east'];

const CORNERS: ReadonlyArray<{ corner: TileCorner; subX: number; subY: number }> = [
  { corner: 'nw', subX: 0, subY: 3 },
  { corner: 'ne', subX: 3, subY: 3 },
  { corner: 'sw', subX: 0, subY: 0 },
  { corner: 'se', subX: 3, subY: 0 },
];

const LAST_SUB = PIXELS_PER_TILE - 1;

export function createMapPixelGrid(bounds: TileBounds): MapPixelGrid {
  const width = (bounds.maxX - bounds.minX + 1) * PIXELS_PER_TILE;
  const height = (bounds.maxY - bounds.minY + 1) * PIXELS_PER_TILE;
  return { bounds, pixels: new Uint8Array(width * height) };
}

function gridWidth(grid: MapPixelGrid): number {
  return (grid.bounds.maxX - grid.bounds.minX + 1) * PIXELS_PER_TILE;
}

/** The pixel at `subX` (0 west to 3 east) and `subY` (0 south to 3 north) inside a tile. */
export function pixelIndex(grid: MapPixelGrid, tile: Tile, subX: number, subY: number): number {
  const column = (tile.x - grid.bounds.minX) * PIXELS_PER_TILE + subX;
  const row = (grid.bounds.maxY - tile.y) * PIXELS_PER_TILE + (LAST_SUB - subY);
  return row * gridWidth(grid) + column;
}

function tilePixels(grid: MapPixelGrid, tile: Tile): MapPixel[][] {
  return Array.from({ length: PIXELS_PER_TILE }, (_, subY) =>
    Array.from({ length: PIXELS_PER_TILE }, (_, subX) => grid.pixels[pixelIndex(grid, tile, subX, subY)] as MapPixel),
  );
}

function edgeCells(edge: TileEdgeName): Array<[subY: number, subX: number]> {
  const line = Array.from({ length: PIXELS_PER_TILE }, (_, along) => along);
  switch (edge) {
    case 'north':
      return line.map((subX) => [LAST_SUB, subX]);
    case 'south':
      return line.map((subX) => [0, subX]);
    case 'west':
      return line.map((subY) => [subY, 0]);
    case 'east':
      return line.map((subY) => [subY, LAST_SUB]);
  }
}

/** The edge a tile's own side lies on, stored the way the wall tools store it, and whether the tile is on its far side. */
function sharedEdge(tile: Tile, edge: TileEdgeName): WallEdge {
  switch (edge) {
    case 'north':
      return { x: tile.x, y: tile.y, side: 'north' };
    case 'south':
      return { x: tile.x, y: tile.y - 1, side: 'north', farSide: true };
    case 'east':
      return { x: tile.x, y: tile.y, side: 'east' };
    case 'west':
      return { x: tile.x - 1, y: tile.y, side: 'east', farSide: true };
  }
}

function filledWith(pixels: MapPixel[], kind: MapPixel): boolean {
  return pixels.every((pixel) => pixel === kind);
}

function onDiagonal(pixels: MapPixel[][], orientation: 'slash' | 'backslash'): MapPixel[] {
  return Array.from({ length: PIXELS_PER_TILE }, (_, step) => pixels[step][orientation === 'slash' ? step : LAST_SUB - step]);
}

function edgeKey({ x, y, side }: WallEdge): string {
  return `${x},${y},${side}`;
}

/** The map draws a wall along the inside of a tile's own edge; a lit corner pixel that is part of no line is a pillar. */
export function detectMapStructures(grid: MapPixelGrid): MapStructures {
  const wallEdges = new Map<string, WallEdge>();
  const doorEdges = new Map<string, WallEdge>();
  const diagonalWalls: DiagonalWall[] = [];
  const diagonalDoors: DiagonalDoor[] = [];
  const pillars: Pillar[] = [];

  for (let y = grid.bounds.maxY; y >= grid.bounds.minY; y--) {
    for (let x = grid.bounds.minX; x <= grid.bounds.maxX; x++) {
      const tile = { x, y };
      const pixels = tilePixels(grid, tile);
      if (pixels.every((row) => filledWith(row, WALL_PIXEL))) continue;

      const covered = new Set<string>();
      const cover = (subY: number, subX: number) => covered.add(`${subY},${subX}`);

      for (const edge of EDGE_NAMES) {
        const cells = edgeCells(edge);
        const line = cells.map(([subY, subX]) => pixels[subY][subX]);
        const kind = line[0];
        if (kind === NO_PIXEL || !filledWith(line, kind)) continue;
        const shared = sharedEdge(tile, edge);
        const edges = kind === DOOR_PIXEL ? doorEdges : wallEdges;
        const alreadyFound = edges.get(edgeKey(shared));
        if (!alreadyFound || (alreadyFound.farSide && !shared.farSide)) edges.set(edgeKey(shared), shared);
        for (const [subY, subX] of cells) cover(subY, subX);
      }

      for (const orientation of ['slash', 'backslash'] as const) {
        const line = onDiagonal(pixels, orientation);
        const kind = line[0];
        if (kind === NO_PIXEL || !filledWith(line, kind)) continue;
        if (kind === DOOR_PIXEL) diagonalDoors.push({ x, y, orientation, open: false });
        else diagonalWalls.push({ x, y, orientation });
        for (let step = 0; step < PIXELS_PER_TILE; step++) cover(step, orientation === 'slash' ? step : LAST_SUB - step);
      }

      for (const { corner, subX, subY } of CORNERS) {
        if (pixels[subY][subX] === WALL_PIXEL && !covered.has(`${subY},${subX}`)) pillars.push({ x, y, corner });
      }
    }
  }

  const doors = [...doorEdges.values()];
  const walls = [...wallEdges.values()].filter((wall) => !doorEdges.has(edgeKey(wall)));
  return { walls, doors, diagonalWalls, diagonalDoors, pillars };
}

export interface StructureCounts {
  walls: number;
  doors: number;
  diagonalWalls: number;
  diagonalDoors: number;
  pillars: number;
}

export function countStructures({ walls, doors, diagonalWalls, diagonalDoors, pillars }: Partial<Record<keyof StructureCounts, ReadonlyArray<unknown>>>): StructureCounts {
  return {
    walls: walls?.length ?? 0,
    doors: doors?.length ?? 0,
    diagonalWalls: diagonalWalls?.length ?? 0,
    diagonalDoors: diagonalDoors?.length ?? 0,
    pillars: pillars?.length ?? 0,
  };
}

export function describeStructureCounts({ walls, doors, diagonalWalls, diagonalDoors, pillars }: StructureCounts): string {
  const parts = [
    [walls, 'wall'],
    [doors, 'door'],
    [diagonalWalls, 'diagonal wall'],
    [diagonalDoors, 'diagonal door'],
    [pillars, 'pillar'],
  ] as const;
  const found = parts.filter(([count]) => count > 0).map(([count, name]) => `${count} ${name}${count === 1 ? '' : 's'}`);
  return found.length === 0 ? 'nothing' : found.join(', ');
}
