import type { Tile, TileBounds } from './tile';

export type WallSide = 'east' | 'north';

export interface WallEdge {
  x: number;
  y: number;
  side: WallSide;
  low?: boolean;
  /** The wall stands in the tile north or east of its edge instead of the tile it is stored on; only its drawing differs. */
  farSide?: boolean;
}

export interface DoorSwing {
  hingeAtEnd?: boolean;
  swingsHigh?: boolean;
}

export interface Door extends WallEdge, DoorSwing {
  open: boolean;
}

export type DiagonalOrientation = 'slash' | 'backslash';

export interface DiagonalWall extends Tile {
  orientation: DiagonalOrientation;
  low?: boolean;
}

export type DiagonalSwing = 'up' | 'down' | 'left' | 'right';

export const DEFAULT_DIAGONAL_SWING: DiagonalSwing = 'down';

export interface DiagonalDoor extends DiagonalWall {
  open: boolean;
  swing?: DiagonalSwing;
}

/** The two corners a physical corner point can canonicalize onto; `se`/`sw` of some tile canonicalize onto these via {@link canonicalPillar}. */
export type PillarCorner = 'ne' | 'nw';

export type TileCorner = PillarCorner | 'se' | 'sw';

/** A pillar as placed by the user: it keeps the exact tile and corner it was clicked on, so it renders where clicked. */
export interface Pillar extends Tile {
  corner: TileCorner;
}

/** The corner point a pillar occupies, as a canonical `ne`/`nw` key — used to detect two pillars sharing one physical corner. */
export interface PillarKey extends Tile {
  corner: PillarCorner;
}

/** `se`/`sw` of a tile are the same corner point as `nw`/`ne` of a neighbour, so they canonicalize onto it. */
export function canonicalPillar(tile: Tile, corner: TileCorner): PillarKey {
  switch (corner) {
    case 'ne':
      return { x: tile.x, y: tile.y, corner: 'ne' };
    case 'nw':
      return { x: tile.x, y: tile.y, corner: 'nw' };
    case 'se':
      return { x: tile.x + 1, y: tile.y - 1, corner: 'nw' };
    case 'sw':
      return { x: tile.x - 1, y: tile.y - 1, corner: 'ne' };
  }
}

export interface TileGrid {
  blockedTiles: Set<number>;
  lowBlockedTiles: Set<number>;
  wallsEast: Set<number>;
  wallsNorth: Set<number>;
  barriersEast: Set<number>;
  barriersNorth: Set<number>;
  doorsEast: Map<number, boolean>;
  doorsNorth: Map<number, boolean>;
  doorOpenEdgesEast: Map<number, WallEdge>;
  doorOpenEdgesNorth: Map<number, WallEdge>;
  openDoorWallsEast: Map<number, number>;
  openDoorWallsNorth: Map<number, number>;
  diagonalDoors: Map<number, boolean>;
  diagonalDoorOpenTiles: Map<number, Tile>;
  diagonalDoorOrientations: Map<number, DiagonalOrientation>;
  openDiagonalDoorBlocks: Map<number, number>;
  entityFlags: Set<number>;
  pillarsNE: Set<number>;
  pillarsNW: Set<number>;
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

export function createGrid(
  blockedTiles: Tile[],
  walls: WallEdge[] = [],
  doors: Door[] = [],
  diagonalDoors: DiagonalDoor[] = [],
  lowBlockedTiles: Tile[] = [],
  pillars: Pillar[] = [],
): TileGrid {
  const canonicalPillars = pillars.map((pillar) => canonicalPillar(pillar, pillar.corner));
  const grid: TileGrid = {
    blockedTiles: new Set(blockedTiles.map(tileKey)),
    lowBlockedTiles: new Set(lowBlockedTiles.map(tileKey)),
    pillarsNE: new Set(canonicalPillars.filter((pillar) => pillar.corner === 'ne').map(tileKey)),
    pillarsNW: new Set(canonicalPillars.filter((pillar) => pillar.corner === 'nw').map(tileKey)),
    wallsEast: new Set(),
    wallsNorth: new Set(),
    barriersEast: new Set(),
    barriersNorth: new Set(),
    doorsEast: new Map(),
    doorsNorth: new Map(),
    doorOpenEdgesEast: new Map(),
    doorOpenEdgesNorth: new Map(),
    openDoorWallsEast: new Map(),
    openDoorWallsNorth: new Map(),
    diagonalDoors: new Map(diagonalDoors.map((door) => [tileKey(door), door.open])),
    diagonalDoorOpenTiles: new Map(diagonalDoors.map((door) => [tileKey(door), diagonalDoorOpenTile(door)])),
    diagonalDoorOrientations: new Map(diagonalDoors.map((door) => [tileKey(door), door.orientation])),
    openDiagonalDoorBlocks: new Map(),
    entityFlags: new Set(),
  };
  for (const wall of walls) {
    const fullEdges = wall.side === 'east' ? grid.wallsEast : grid.wallsNorth;
    const lowEdges = wall.side === 'east' ? grid.barriersEast : grid.barriersNorth;
    (wall.low ? lowEdges : fullEdges).add(tileKey(wall));
  }
  for (const door of diagonalDoors) {
    if (door.open) addOpenDiagonalDoorBlock(grid, diagonalDoorOpenTile(door));
  }
  for (const door of doors) {
    const isEast = door.side === 'east';
    const openEdge = doorOpenEdge(door);
    (isEast ? grid.doorsEast : grid.doorsNorth).set(tileKey(door), door.open);
    (isEast ? grid.doorOpenEdgesEast : grid.doorOpenEdgesNorth).set(tileKey(door), openEdge);
    if (door.open) addOpenDoorWall(grid, openEdge);
  }
  return grid;
}

/**
 * A door is a wall piece that swings 90 degrees about one end of its edge, so open it lies along the perpendicular edge at
 * the hinge, on the east or north side (swingsHigh) or the west or south side of the door's own edge.
 */
export function doorOpenEdge({ x, y, side, hingeAtEnd = false, swingsHigh = false }: WallEdge & DoorSwing): WallEdge {
  if (side === 'east') return { side: 'north', x: x + (swingsHigh ? 1 : 0), y: hingeAtEnd ? y : y - 1 };
  return { side: 'east', x: hingeAtEnd ? x : x - 1, y: y + (swingsHigh ? 1 : 0) };
}

const SWING_OFFSETS: Record<DiagonalSwing, readonly [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

/** The tile an open diagonal door stands in: one tile up, down, left or right of the tile it blocks when closed. */
export function diagonalDoorOpenTile({ x, y, swing = DEFAULT_DIAGONAL_SWING }: Tile & { swing?: DiagonalSwing }): Tile {
  const [dx, dy] = SWING_OFFSETS[swing];
  return { x: x + dx, y: y + dy };
}

/** The two tiles diagonal to a diagonal door's tile that are off its wall line, as (x, y) with y pointing north. */
export function diagonalDoorSideCorners({ x, y }: Tile, orientation: DiagonalOrientation): [Tile, Tile] {
  return orientation === 'backslash'
    ? [{ x: x + 1, y: y + 1 }, { x: x - 1, y: y - 1 }]
    : [{ x: x - 1, y: y + 1 }, { x: x + 1, y: y - 1 }];
}

export function perpendicularOrientation(orientation: DiagonalOrientation): DiagonalOrientation {
  return orientation === 'slash' ? 'backslash' : 'slash';
}

/**
 * The corner of its tile a diagonal door hinges on, in tile corner coordinates (x east, y north). A door swinging 90 degrees
 * about this corner ends up in the neighbouring tile that also touches it.
 */
export function diagonalDoorHinge({ x, y, orientation, swing = DEFAULT_DIAGONAL_SWING }: DiagonalWall & { swing?: DiagonalSwing }): Tile {
  if (orientation === 'backslash') return swing === 'down' || swing === 'right' ? { x: x + 1, y } : { x, y: y + 1 };
  return swing === 'down' || swing === 'left' ? { x, y } : { x: x + 1, y: y + 1 };
}

function removeOpenDiagonalDoorBlock(grid: TileGrid, tile: Tile): void {
  const key = tileKey(tile);
  const remaining = (grid.openDiagonalDoorBlocks.get(key) ?? 0) - 1;
  if (remaining > 0) grid.openDiagonalDoorBlocks.set(key, remaining);
  else grid.openDiagonalDoorBlocks.delete(key);
}

function addOpenDiagonalDoorBlock(grid: TileGrid, tile: Tile): void {
  const key = tileKey(tile);
  grid.openDiagonalDoorBlocks.set(key, (grid.openDiagonalDoorBlocks.get(key) ?? 0) + 1);
}

function removeOpenDoorWall(grid: TileGrid, edge: WallEdge): void {
  const walls = edge.side === 'east' ? grid.openDoorWallsEast : grid.openDoorWallsNorth;
  const key = tileKey(edge);
  const remaining = (walls.get(key) ?? 0) - 1;
  if (remaining > 0) walls.set(key, remaining);
  else walls.delete(key);
}

function addOpenDoorWall(grid: TileGrid, edge: WallEdge): void {
  const walls = edge.side === 'east' ? grid.openDoorWallsEast : grid.openDoorWallsNorth;
  const key = tileKey(edge);
  walls.set(key, (walls.get(key) ?? 0) + 1);
}

export function rangeBounds(spawn: Tile, range: number, size: number): TileBounds {
  return {
    minX: spawn.x - range,
    maxX: spawn.x + range + size - 1,
    minY: spawn.y - range,
    maxY: spawn.y + range + size - 1,
  };
}

export function isWalkableTerrain(grid: TileGrid, tile: Tile, opensDoors = false): boolean {
  const key = tileKey(tile);
  if (grid.blockedTiles.has(key) || grid.lowBlockedTiles.has(key) || grid.openDiagonalDoorBlocks.has(key)) return false;
  return opensDoors || grid.diagonalDoors.get(key) !== false;
}

export function isTileBlockingSight(grid: TileGrid, tile: Tile): boolean {
  const key = tileKey(tile);
  return grid.blockedTiles.has(key) || grid.openDiagonalDoorBlocks.has(key) || grid.diagonalDoors.get(key) === false;
}

interface EdgeLookup {
  isEast: boolean;
  key: number;
}

function edgeBetween(from: Tile, to: Tile): EdgeLookup {
  if (to.x === from.x + 1) return { isEast: true, key: tileKey(from) };
  if (to.x === from.x - 1) return { isEast: true, key: tileKey(to) };
  if (to.y === from.y + 1) return { isEast: false, key: tileKey(from) };
  return { isEast: false, key: tileKey(to) };
}

export function isEdgeBlocked(grid: TileGrid, from: Tile, to: Tile, opensDoors = false): boolean {
  const { isEast, key } = edgeBetween(from, to);
  if ((isEast ? grid.wallsEast : grid.wallsNorth).has(key)) return true;
  if ((isEast ? grid.barriersEast : grid.barriersNorth).has(key)) return true;
  if ((isEast ? grid.openDoorWallsEast : grid.openDoorWallsNorth).has(key)) return true;
  const isClosedDoor = (isEast ? grid.doorsEast : grid.doorsNorth).get(key) === false;
  return isClosedDoor && !opensDoors;
}

/** The owner tile and corner that a diagonal step between two tiles passes through (`to` one step NE/NW/SE/SW of `from`). */
function diagonalCornerBetween(from: Tile, to: Tile): { corner: PillarCorner; key: number } {
  if (to.x === from.x + 1 && to.y === from.y + 1) return { corner: 'ne', key: tileKey(from) };
  if (to.x === from.x - 1 && to.y === from.y + 1) return { corner: 'nw', key: tileKey(from) };
  if (to.x === from.x + 1 && to.y === from.y - 1) return { corner: 'nw', key: tileKey(to) };
  return { corner: 'ne', key: tileKey(to) };
}

export function isDiagonalEdgeBlocked(grid: TileGrid, from: Tile, to: Tile): boolean {
  const { corner, key } = diagonalCornerBetween(from, to);
  return (corner === 'ne' ? grid.pillarsNE : grid.pillarsNW).has(key);
}

export function isEdgeBlockingSight(grid: TileGrid, from: Tile, to: Tile): boolean {
  const { isEast, key } = edgeBetween(from, to);
  if ((isEast ? grid.wallsEast : grid.wallsNorth).has(key)) return true;
  if ((isEast ? grid.openDoorWallsEast : grid.openDoorWallsNorth).has(key)) return true;
  return (isEast ? grid.doorsEast : grid.doorsNorth).get(key) === false;
}

export function openDiagonalDoorAt(grid: TileGrid, tile: Tile): void {
  const key = tileKey(tile);
  if (grid.diagonalDoors.get(key) !== false) return;
  grid.diagonalDoors.set(key, true);
  const openTile = grid.diagonalDoorOpenTiles.get(key);
  if (openTile) addOpenDiagonalDoorBlock(grid, openTile);
}

export interface DoorRef {
  x: number;
  y: number;
  side: WallSide;
}

function doorsOnSide(grid: TileGrid, side: WallSide): Map<number, boolean> {
  return side === 'east' ? grid.doorsEast : grid.doorsNorth;
}

function openEdgesOnSide(grid: TileGrid, side: WallSide): Map<number, WallEdge> {
  return side === 'east' ? grid.doorOpenEdgesEast : grid.doorOpenEdgesNorth;
}

export type DoorTarget = { kind: 'edge'; door: DoorRef } | { kind: 'diagonal'; tile: Tile };

export function isDiagonalDoorOpen(grid: TileGrid, tile: Tile): boolean | undefined {
  return grid.diagonalDoors.get(tileKey(tile));
}

/** The tile a diagonal door currently stands in: its own tile when closed, the tile it swung into when open. */
export function diagonalDoorOwner(grid: TileGrid, tile: Tile): Tile | null {
  const isOpen = isDiagonalDoorOpen(grid, tile);
  if (isOpen === undefined) return null;
  return isOpen ? (grid.diagonalDoorOpenTiles.get(tileKey(tile)) ?? null) : tile;
}

/** Opens or closes a diagonal door, moving its block between its own tile and the tile it swings into. Returns false if nothing changed. */
export function setDiagonalDoorOpen(grid: TileGrid, tile: Tile, open: boolean): boolean {
  const key = tileKey(tile);
  const openTile = grid.diagonalDoorOpenTiles.get(key);
  if (grid.diagonalDoors.get(key) === undefined || grid.diagonalDoors.get(key) === open || !openTile) return false;
  grid.diagonalDoors.set(key, open);
  if (open) addOpenDiagonalDoorBlock(grid, openTile);
  else removeOpenDiagonalDoorBlock(grid, openTile);
  return true;
}

export function isDoorOpen(grid: TileGrid, door: DoorRef): boolean | undefined {
  return doorsOnSide(grid, door.side).get(tileKey(door));
}

/** Opens or closes a door, moving its wall between the closed edge and the swung edge. Returns false if nothing changed. */
export function setDoorOpen(grid: TileGrid, door: DoorRef, open: boolean): boolean {
  const states = doorsOnSide(grid, door.side);
  const key = tileKey(door);
  const openEdge = openEdgesOnSide(grid, door.side).get(key);
  if (states.get(key) === undefined || states.get(key) === open || !openEdge) return false;
  states.set(key, open);
  if (open) addOpenDoorWall(grid, openEdge);
  else removeOpenDoorWall(grid, openEdge);
  return true;
}

/**
 * The tile whose edge a door's wall currently lies on, and which edge: reaching the door means standing on that tile or on
 * the three neighbours that are not behind the wall.
 */
export function doorReach(grid: TileGrid, door: DoorRef): { owner: Tile; side: WallSide } | null {
  const isOpen = isDoorOpen(grid, door);
  if (isOpen === undefined) return null;
  const piece = isOpen ? openEdgesOnSide(grid, door.side).get(tileKey(door)) : door;
  return piece ? { owner: { x: piece.x, y: piece.y }, side: piece.side } : null;
}

export function openDoorBetween(grid: TileGrid, from: Tile, to: Tile): void {
  const { isEast, key } = edgeBetween(from, to);
  const doors = isEast ? grid.doorsEast : grid.doorsNorth;
  if (doors.get(key) !== false) return;
  doors.set(key, true);
  const openEdge = (isEast ? grid.doorOpenEdgesEast : grid.doorOpenEdgesNorth).get(key);
  if (openEdge) addOpenDoorWall(grid, openEdge);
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
