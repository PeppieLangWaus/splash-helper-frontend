import { describe, expect, it } from 'vitest';
import { nextFollowStep, predictPath } from './followStep';
import { createGrid } from './grid';

const openGrid = (blockedTiles: Array<{ x: number; y: number }> = []) => createGrid(blockedTiles);

describe('nextFollowStep', () => {
  it('reports arrival when already on the target', () => {
    expect(nextFollowStep(openGrid(), { x: 3, y: 3 }, 1, { x: 3, y: 3 })).toEqual({ kind: 'arrived' });
  });

  it('moves diagonally first when both axes differ', () => {
    expect(nextFollowStep(openGrid(), { x: 2, y: 2 }, 1, { x: 6, y: 4 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 3 },
    });
  });

  it('moves straight once one axis is aligned', () => {
    expect(nextFollowStep(openGrid(), { x: 2, y: 4 }, 1, { x: 6, y: 4 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 4 },
    });
  });

  it('slides horizontally when the diagonal tile is blocked', () => {
    const grid = openGrid([{ x: 3, y: 3 }]);
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });
  });

  it('refuses a diagonal that cuts a blocked corner', () => {
    const grid = openGrid([{ x: 3, y: 2 }]);
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({
      kind: 'step',
      to: { x: 2, y: 3 },
    });
  });

  it('only tries the vertical fallback while the target is more than one tile away', () => {
    const farWall = openGrid([{ x: 3, y: 3 }, { x: 3, y: 2 }]);
    expect(nextFollowStep(farWall, { x: 2, y: 2 }, 1, { x: 3, y: 5 })).toEqual({
      kind: 'step',
      to: { x: 2, y: 3 },
    });

    const nearWall = openGrid([{ x: 3, y: 3 }, { x: 3, y: 2 }]);
    expect(nextFollowStep(nearWall, { x: 2, y: 2 }, 1, { x: 3, y: 3 })).toEqual({ kind: 'stuck' });
  });

  it('is stuck against a wall on the same row', () => {
    const grid = openGrid([{ x: 3, y: 4 }]);
    expect(nextFollowStep(grid, { x: 2, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'stuck' });
  });

  it('requires the whole footprint of a larger NPC to be walkable', () => {
    const grid = openGrid([{ x: 5, y: 3 }]);
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 2, { x: 7, y: 2 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });
    expect(nextFollowStep(grid, { x: 3, y: 2 }, 2, { x: 7, y: 2 })).toEqual({ kind: 'stuck' });
  });
});

describe('edge walls', () => {
  const gridWith = (...walls: Array<{ x: number; y: number; side: 'east' | 'north' }>) => createGrid([], walls);

  it('blocks a straight step across the wall from either side', () => {
    const grid = gridWith({ x: 3, y: 4, side: 'east' });
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'stuck' });
    expect(nextFollowStep(grid, { x: 4, y: 4 }, 1, { x: 1, y: 4 })).toEqual({ kind: 'stuck' });
  });

  it('leaves the tiles beside the wall passable', () => {
    const grid = gridWith({ x: 3, y: 4, side: 'east' });
    expect(nextFollowStep(grid, { x: 3, y: 5 }, 1, { x: 6, y: 5 })).toEqual({ kind: 'step', to: { x: 4, y: 5 } });
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 3, y: 8 })).toEqual({ kind: 'step', to: { x: 3, y: 5 } });
  });

  it('refuses a diagonal when the first leg crosses a wall and goes vertical instead', () => {
    const grid = gridWith({ x: 2, y: 2, side: 'east' });
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({ kind: 'step', to: { x: 2, y: 3 } });
  });

  it('refuses a diagonal when the second leg crosses a wall and goes horizontal instead', () => {
    const wallOnSecondLeg = gridWith({ x: 3, y: 2, side: 'north' });
    expect(nextFollowStep(wallOnSecondLeg, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });

    const wallOnOtherRoute = gridWith({ x: 2, y: 3, side: 'east' });
    expect(nextFollowStep(wallOnOtherRoute, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });
  });

  it('allows a diagonal when the walls only run along the corner it passes', () => {
    const grid = gridWith({ x: 3, y: 3, side: 'north' }, { x: 3, y: 3, side: 'east' });
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({ kind: 'step', to: { x: 3, y: 3 } });
  });
});

describe('predictPath', () => {
  it('steps around occupied tiles like the walking NPC does', () => {
    const occupied = [{ x: 3, y: 3 }];
    const isOccupied = (to: { x: number; y: number }) => occupied.some((tile) => tile.x === to.x && tile.y === to.y);
    expect(predictPath(createGrid([]), { x: 2, y: 2 }, 1, [{ x: 5, y: 3 }], { isOccupied })).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 3 },
      { x: 5, y: 3 },
    ]);
  });

  it('lists every tile the dumb pathfinder will step on', () => {
    const grid = createGrid([]);
    expect(predictPath(grid, { x: 2, y: 2 }, 1, [{ x: 5, y: 4 }])).toEqual([
      { x: 3, y: 3 },
      { x: 4, y: 4 },
      { x: 5, y: 4 },
    ]);
  });

  it('continues through each waypoint in turn', () => {
    const grid = createGrid([]);
    expect(predictPath(grid, { x: 1, y: 1 }, 1, [{ x: 3, y: 1 }, { x: 3, y: 3 }])).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ]);
  });

  it('ends where the pathfinder gets stuck', () => {
    const grid = createGrid([], [{ x: 4, y: 2, side: 'east' }]);
    expect(predictPath(grid, { x: 2, y: 2 }, 1, [{ x: 8, y: 2 }])).toEqual([
      { x: 3, y: 2 },
      { x: 4, y: 2 },
    ]);
  });
});

describe('doors', () => {
  const closedDoor = [{ x: 3, y: 4, side: 'east' as const, open: false }];
  const openDoor = [{ x: 3, y: 4, side: 'east' as const, open: true }];

  it('blocks an NPC at a closed door', () => {
    const grid = createGrid([], [], closedDoor);
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'stuck' });
    expect(nextFollowStep(grid, { x: 4, y: 4 }, 1, { x: 1, y: 4 })).toEqual({ kind: 'stuck' });
  });

  it('lets a mover that opens doors through a closed door', () => {
    const grid = createGrid([], [], closedDoor);
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 }, { opensDoors: true })).toEqual({
      kind: 'step',
      to: { x: 4, y: 4 },
    });
  });

  it('lets anyone through an open door', () => {
    const grid = createGrid([], [], openDoor);
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'step', to: { x: 4, y: 4 } });
  });

  it('only lets a mover cross a closed door with a straight step, never a diagonal one', () => {
    const grid = createGrid([], [], [{ x: 2, y: 2, side: 'east', open: false }]);
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 }, { opensDoors: true })).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({ kind: 'step', to: { x: 2, y: 3 } });
  });
});

describe('low barriers', () => {
  it('block movement like a wall, from either side', () => {
    const grid = createGrid([], [{ x: 3, y: 4, side: 'east', low: true }]);
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'stuck' });
    expect(nextFollowStep(grid, { x: 4, y: 4 }, 1, { x: 1, y: 4 })).toEqual({ kind: 'stuck' });
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 }, { opensDoors: true })).toEqual({ kind: 'stuck' });
  });

  it('block movement through a low diagonal wall tile', () => {
    const grid = createGrid([], [], [], [], [{ x: 4, y: 4 }]);
    expect(nextFollowStep(grid, { x: 3, y: 4 }, 1, { x: 6, y: 4 })).toEqual({ kind: 'stuck' });
  });
});

describe('pillars', () => {
  it('blocks the one diagonal step through the corner it occupies', () => {
    const grid = createGrid([], [], [], [], [], [{ x: 2, y: 2, corner: 'ne' }]);
    expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({ kind: 'step', to: { x: 3, y: 2 } });
  });

  it('leaves the perpendicular diagonal through the same corner open', () => {
    const grid = createGrid([], [], [], [], [], [{ x: 2, y: 2, corner: 'ne' }]);
    expect(nextFollowStep(grid, { x: 3, y: 2 }, 1, { x: 0, y: 4 })).toEqual({ kind: 'step', to: { x: 2, y: 3 } });
  });

  it('blocks the edge from either diagonal neighbour', () => {
    const grid = createGrid([], [], [], [], [], [{ x: 2, y: 2, corner: 'ne' }]);
    expect(nextFollowStep(grid, { x: 3, y: 3 }, 1, { x: -1, y: -1 })).toEqual({ kind: 'step', to: { x: 2, y: 3 } });
  });

  it('does not block the tile it stands in, only the diagonal through its corner', () => {
    const grid = createGrid([], [], [], [], [], [{ x: 2, y: 2, corner: 'ne' }]);
    expect(nextFollowStep(grid, { x: 1, y: 2 }, 1, { x: 2, y: 2 })).toEqual({ kind: 'step', to: { x: 2, y: 2 } });
  });

  it('blocks the same corner+diagonal whether described directly or as se/sw of a neighbouring tile', () => {
    // (2,2) 'ne' and (3,3) 'sw' both canonicalize to the same ne-type corner, blocking the same SW-NE diagonal.
    const direct = createGrid([], [], [], [], [], [{ x: 2, y: 2, corner: 'ne' }]);
    const viaSw = createGrid([], [], [], [], [], [{ x: 3, y: 3, corner: 'sw' }]);
    for (const grid of [direct, viaSw]) {
      expect(nextFollowStep(grid, { x: 2, y: 2 }, 1, { x: 6, y: 6 })).toEqual({ kind: 'step', to: { x: 3, y: 2 } });
    }
  });
});

describe('nextFollowStep around occupied tiles', () => {
  const occupying = (...tiles: Array<{ x: number; y: number }>) => ({
    isOccupied: (to: { x: number; y: number }) => tiles.some((tile) => tile.x === to.x && tile.y === to.y),
  });

  it('falls back to the horizontal step when the diagonal tile is occupied', () => {
    expect(nextFollowStep(openGrid(), { x: 2, y: 2 }, 1, { x: 6, y: 6 }, occupying({ x: 3, y: 3 }))).toEqual({
      kind: 'step',
      to: { x: 3, y: 2 },
    });
  });

  it('falls back to the vertical step when the diagonal and horizontal tiles are occupied', () => {
    expect(nextFollowStep(openGrid(), { x: 2, y: 2 }, 1, { x: 6, y: 6 }, occupying({ x: 3, y: 3 }, { x: 3, y: 2 }))).toEqual({
      kind: 'step',
      to: { x: 2, y: 3 },
    });
  });

  it('reports the preferred tile as blocked, not stuck, when every open step is occupied', () => {
    expect(nextFollowStep(openGrid(), { x: 2, y: 4 }, 1, { x: 6, y: 4 }, occupying({ x: 3, y: 4 }))).toEqual({
      kind: 'blocked',
      wanted: { x: 3, y: 4 },
    });
  });

  it('stays stuck when walls, not occupants, leave no step', () => {
    const grid = openGrid([{ x: 3, y: 4 }]);
    expect(nextFollowStep(grid, { x: 2, y: 4 }, 1, { x: 6, y: 4 }, occupying({ x: 3, y: 4 }))).toEqual({ kind: 'stuck' });
  });
});
