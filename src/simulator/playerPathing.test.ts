import { describe, expect, it } from 'vitest';
import { createGrid } from './grid';
import { planPathIntoMeleeRange, planPlayerRoute } from './playerPathing';
import type { Tile } from './tile';

const WALL_SPAN = Array.from({ length: 241 }, (_, index) => index - 120);

const wallColumn = (x: number, gapAtY?: number): Tile[] =>
  WALL_SPAN.filter((y) => y !== gapAtY).map((y) => ({ x, y }));

describe('planPlayerRoute', () => {
  it('returns only the corner tiles of the route', () => {
    const grid = createGrid([]);
    expect(planPlayerRoute(grid, { x: 2, y: 2 }, { x: 8, y: 2 })).toEqual([{ x: 8, y: 2 }]);
  });

  it('keeps a diagonal run as a single checkpoint', () => {
    const grid = createGrid([]);
    expect(planPlayerRoute(grid, { x: 2, y: 2 }, { x: 6, y: 6 })).toEqual([{ x: 6, y: 6 }]);
  });

  it('routes around a wall through its gap', () => {
    const grid = createGrid(wallColumn(5, 14));
    const route = planPlayerRoute(grid, { x: 2, y: 10 }, { x: 8, y: 10 });
    expect(route.length).toBeGreaterThan(1);
    expect(route[route.length - 1]).toEqual({ x: 8, y: 10 });
  });

  it('walks to the nearest reachable tile when the click is unreachable', () => {
    const grid = createGrid(wallColumn(5));
    const route = planPlayerRoute(grid, { x: 2, y: 10 }, { x: 8, y: 10 });
    expect(route[route.length - 1]).toEqual({ x: 4, y: 10 });
  });

  it('does not move when no reachable tile lies within ten tiles of the click', () => {
    const grid = createGrid(wallColumn(5));
    expect(planPlayerRoute(grid, { x: 2, y: 10 }, { x: 25, y: 10 })).toEqual([]);
  });

  it('returns no route when clicking the current tile', () => {
    const grid = createGrid([]);
    expect(planPlayerRoute(grid, { x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([]);
  });

  it('caps the route at 25 checkpoints', () => {
    const grid = createGrid([]);
    const route = planPlayerRoute(grid, { x: 0, y: 0 }, { x: 60, y: 30 });
    expect(route.length).toBeGreaterThan(0);
    expect(route.length).toBeLessThanOrEqual(25);
  });
});

describe('planPlayerRoute with edge walls', () => {
  const edgeWall = (x: number, gapAtY?: number) =>
    WALL_SPAN.filter((y) => y !== gapAtY).map((y) => ({ x, y, side: 'east' as const }));

  it('walks up to a wall that has no gap', () => {
    const grid = createGrid([], edgeWall(4));
    const route = planPlayerRoute(grid, { x: 2, y: 10 }, { x: 8, y: 10 });
    expect(route[route.length - 1]).toEqual({ x: 4, y: 10 });
  });

  it('routes through the gap in a wall', () => {
    const grid = createGrid([], edgeWall(4, 14));
    const route = planPlayerRoute(grid, { x: 2, y: 10 }, { x: 8, y: 10 });
    expect(route.length).toBeGreaterThan(1);
    expect(route[route.length - 1]).toEqual({ x: 8, y: 10 });
  });
});

describe('planPlayerRoute with doors', () => {
  const wallWithDoor = (doorOpen: boolean) =>
    createGrid(
      [],
      WALL_SPAN.filter((y) => y !== 10).map((y) => ({ x: 4, y, side: 'east' as const })),
      [{ x: 4, y: 10, side: 'east', open: doorOpen }],
    );

  it('walks straight through a closed door', () => {
    expect(planPlayerRoute(wallWithDoor(false), { x: 2, y: 10 }, { x: 8, y: 10 })).toEqual([{ x: 8, y: 10 }]);
  });

  it('walks straight through an open door', () => {
    expect(planPlayerRoute(wallWithDoor(true), { x: 2, y: 10 }, { x: 8, y: 10 })).toEqual([{ x: 8, y: 10 }]);
  });
});

describe('planPlayerRoute with diagonal doors', () => {
  it('walks straight through a closed diagonal door tile', () => {
    const grid = createGrid([], [], [], [{ x: 5, y: 10, orientation: 'slash', open: false }]);
    expect(planPlayerRoute(grid, { x: 2, y: 10 }, { x: 8, y: 10 })).toEqual([{ x: 8, y: 10 }]);
  });
});

describe('planPathIntoMeleeRange', () => {
  it('ends on a tile beside the target', () => {
    const grid = createGrid([]);
    const path = planPathIntoMeleeRange(grid, { x: 0, y: 0 }, 1, { x: 6, y: 3 });
    const end = path[path.length - 1];
    expect(Math.abs(end.x - 6) + Math.abs(end.y - 3)).toBe(1);
  });

  it('picks the first tile found in west, east, south, north order when two are equally near', () => {
    const grid = createGrid([]);
    expect(planPathIntoMeleeRange(grid, { x: -2, y: 10 }, 1, { x: -1, y: 9 })).toEqual([{ x: -1, y: 10 }]);
    expect(planPathIntoMeleeRange(grid, { x: -1, y: 9 }, 1, { x: -3, y: 10 })).toEqual([{ x: -2, y: 10 }]);
  });

  it('prefers the tile that is nearest by walking, not in a straight line', () => {
    const wallWithGap = createGrid([], WALL_SPAN.filter((y) => y !== 20).map((y) => ({ x: 4, y, side: 'east' as const })));
    const path = planPathIntoMeleeRange(wallWithGap, { x: 2, y: 5 }, 1, { x: 6, y: 5 });
    expect(path.length).toBeGreaterThan(10);
  });

  it('heads for the closest reachable tile when the target cannot be reached', () => {
    const wall = createGrid([], WALL_SPAN.map((y) => ({ x: 4, y, side: 'east' as const })));
    const path = planPathIntoMeleeRange(wall, { x: 2, y: 5 }, 1, { x: 6, y: 5 });
    expect(path[path.length - 1]).toEqual({ x: 4, y: 5 });
  });
});
