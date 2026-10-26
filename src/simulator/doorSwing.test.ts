import { describe, expect, it } from 'vitest';
import {
  createGrid,
  diagonalDoorHinge,
  diagonalDoorOpenTile,
  doorOpenEdge,
  isEdgeBlocked,
  isEdgeBlockingSight,
  isTileBlockingSight,
  isWalkableTerrain,
  openDiagonalDoorAt,
  openDoorBetween,
} from './grid';
import type { DiagonalDoor, Door } from './grid';

const door = (overrides: Partial<Door> = {}): Door => ({ x: 3, y: 1, side: 'east', open: false, ...overrides });

describe('where an open door lies', () => {
  it.each([
    [{ side: 'east', hingeAtEnd: false, swingsHigh: false }, { side: 'north', x: 3, y: 0 }],
    [{ side: 'east', hingeAtEnd: true, swingsHigh: false }, { side: 'north', x: 3, y: 1 }],
    [{ side: 'east', hingeAtEnd: false, swingsHigh: true }, { side: 'north', x: 4, y: 0 }],
    [{ side: 'east', hingeAtEnd: true, swingsHigh: true }, { side: 'north', x: 4, y: 1 }],
    [{ side: 'north', hingeAtEnd: false, swingsHigh: false }, { side: 'east', x: 2, y: 1 }],
    [{ side: 'north', hingeAtEnd: true, swingsHigh: false }, { side: 'east', x: 3, y: 1 }],
    [{ side: 'north', hingeAtEnd: false, swingsHigh: true }, { side: 'east', x: 2, y: 2 }],
    [{ side: 'north', hingeAtEnd: true, swingsHigh: true }, { side: 'east', x: 3, y: 2 }],
  ] as const)('%j swings to %j', (swing, expected) => {
    expect(doorOpenEdge({ x: 3, y: 1, ...swing })).toEqual(expected);
  });

  it('defaults to hinging at the south or west end and opening toward the south or west', () => {
    expect(doorOpenEdge({ x: 3, y: 1, side: 'east' })).toEqual({ side: 'north', x: 3, y: 0 });
  });

  it('always lies along an edge that touches the door’s own edge at the hinge', () => {
    for (const side of ['east', 'north'] as const) {
      for (const hingeAtEnd of [false, true]) {
        for (const swingsHigh of [false, true]) {
          const open = doorOpenEdge({ x: 0, y: 0, side, hingeAtEnd, swingsHigh });
          expect(open.side).not.toBe(side);
        }
      }
    }
  });
});

describe('a door as a wall that swings', () => {
  const crossing = { from: { x: 3, y: 1 }, to: { x: 4, y: 1 } };
  const swungAcross = { from: { x: 3, y: 0 }, to: { x: 3, y: 1 } };

  it('blocks its own edge when closed and leaves the swung edge free', () => {
    const grid = createGrid([], [], [door()]);
    expect(isEdgeBlocked(grid, crossing.from, crossing.to)).toBe(true);
    expect(isEdgeBlockingSight(grid, crossing.from, crossing.to)).toBe(true);
    expect(isEdgeBlocked(grid, swungAcross.from, swungAcross.to)).toBe(false);
  });

  it('moves the wall to the swung edge when open', () => {
    const grid = createGrid([], [], [door({ open: true })]);
    expect(isEdgeBlocked(grid, crossing.from, crossing.to)).toBe(false);
    expect(isEdgeBlocked(grid, swungAcross.from, swungAcross.to)).toBe(true);
    expect(isEdgeBlockingSight(grid, swungAcross.from, swungAcross.to)).toBe(true);
  });

  it('puts the wall in the swung position as soon as a player opens it', () => {
    const grid = createGrid([], [], [door()]);
    openDoorBetween(grid, crossing.from, crossing.to);
    expect(isEdgeBlocked(grid, crossing.from, crossing.to)).toBe(false);
    expect(isEdgeBlocked(grid, swungAcross.from, swungAcross.to)).toBe(true);
  });

  it('keeps blocking the swung edge even for a player that opens doors', () => {
    const grid = createGrid([], [], [door({ open: true })]);
    expect(isEdgeBlocked(grid, swungAcross.from, swungAcross.to, true)).toBe(true);
  });

  it('swings the opposite way for a door facing the other side', () => {
    const grid = createGrid([], [], [door({ open: true, hingeAtEnd: true, swingsHigh: true })]);
    expect(isEdgeBlocked(grid, { x: 4, y: 1 }, { x: 4, y: 2 })).toBe(true);
    expect(isEdgeBlocked(grid, swungAcross.from, swungAcross.to)).toBe(false);
  });
});

describe('diagonal doors that swing a tile over', () => {
  const diagonalDoor = (overrides: Partial<DiagonalDoor> = {}): DiagonalDoor => ({
    x: 3,
    y: 1,
    orientation: 'backslash',
    open: false,
    ...overrides,
  });

  it.each([
    ['backslash', 'down', { x: 3, y: 0 }, { x: 4, y: 1 }],
    ['backslash', 'right', { x: 4, y: 1 }, { x: 4, y: 1 }],
    ['backslash', 'up', { x: 3, y: 2 }, { x: 3, y: 2 }],
    ['backslash', 'left', { x: 2, y: 1 }, { x: 3, y: 2 }],
    ['slash', 'down', { x: 3, y: 0 }, { x: 3, y: 1 }],
    ['slash', 'left', { x: 2, y: 1 }, { x: 3, y: 1 }],
    ['slash', 'up', { x: 3, y: 2 }, { x: 4, y: 2 }],
    ['slash', 'right', { x: 4, y: 1 }, { x: 4, y: 2 }],
  ] as const)('a %s door swinging %s opens in %j about corner %j', (orientation, swing, openTile, hinge) => {
    const door = diagonalDoor({ orientation, swing });
    expect(diagonalDoorOpenTile(door)).toEqual(openTile);
    expect(diagonalDoorHinge(door)).toEqual(hinge);
  });

  it('always hinges on a corner that both the closed and the open tile touch', () => {
    const touches = (tile: { x: number; y: number }, corner: { x: number; y: number }) =>
      corner.x >= tile.x && corner.x <= tile.x + 1 && corner.y >= tile.y && corner.y <= tile.y + 1;
    for (const orientation of ['slash', 'backslash'] as const) {
      for (const swing of ['up', 'down', 'left', 'right'] as const) {
        const door = diagonalDoor({ orientation, swing });
        const hinge = diagonalDoorHinge(door);
        expect(touches(door, hinge)).toBe(true);
        expect(touches(diagonalDoorOpenTile(door), hinge)).toBe(true);
      }
    }
  });

  it('swings down by default', () => {
    expect(diagonalDoorOpenTile(diagonalDoor())).toEqual({ x: 3, y: 0 });
  });

  it('blocks its whole tile when closed, and the tile it swung into when open', () => {
    const closed = createGrid([], [], [], [diagonalDoor({ swing: 'right' })]);
    expect(isWalkableTerrain(closed, { x: 3, y: 1 })).toBe(false);
    expect(isTileBlockingSight(closed, { x: 3, y: 1 })).toBe(true);
    expect(isWalkableTerrain(closed, { x: 4, y: 1 })).toBe(true);

    const open = createGrid([], [], [], [diagonalDoor({ swing: 'right', open: true })]);
    expect(isWalkableTerrain(open, { x: 3, y: 1 })).toBe(true);
    expect(isWalkableTerrain(open, { x: 4, y: 1 })).toBe(false);
    expect(isTileBlockingSight(open, { x: 4, y: 1 })).toBe(true);
    expect(isWalkableTerrain(open, { x: 4, y: 1 }, true)).toBe(false);
  });

  it('moves the block into the neighbouring tile as soon as a player opens it', () => {
    const grid = createGrid([], [], [], [diagonalDoor({ swing: 'up' })]);
    openDiagonalDoorAt(grid, { x: 3, y: 1 });
    expect(isWalkableTerrain(grid, { x: 3, y: 1 })).toBe(true);
    expect(isWalkableTerrain(grid, { x: 3, y: 2 })).toBe(false);
  });
});

describe('a diagonal wall run with a door in it', () => {
  const run = [0, 1, 3, 4].map((step) => ({ x: step, y: -step, orientation: 'backslash' as const }));
  const blockedTiles = (grid: ReturnType<typeof createGrid>) =>
    Array.from({ length: 5 }, (_, row) => Array.from({ length: 5 }, (_, column) => ({ x: column, y: -row })))
      .flat()
      .filter((tile) => !isWalkableTerrain(grid, tile))
      .map((tile) => `${tile.x},${-tile.y}`); // column,row

  it('blocks the whole door tile while closed, as part of the run', () => {
    const grid = createGrid(run, [], [], [{ x: 2, y: -2, orientation: 'backslash', open: false, swing: 'right' }]);
    expect(blockedTiles(grid).sort()).toEqual(['0,0', '1,1', '2,2', '3,3', '4,4']);
  });

  it('turns into the mirrored diagonal one tile over when opened, leaving the old tile free', () => {
    const grid = createGrid(run, [], [], [{ x: 2, y: -2, orientation: 'backslash', open: false, swing: 'right' }]);
    openDiagonalDoorAt(grid, { x: 2, y: -2 });
    expect(blockedTiles(grid).sort()).toEqual(['0,0', '1,1', '3,2', '3,3', '4,4']);
    expect(diagonalDoorOpenTile({ x: 2, y: -2, swing: 'right' })).toEqual({ x: 3, y: -2 });
  });
});
