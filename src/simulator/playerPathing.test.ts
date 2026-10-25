import { describe, expect, it } from 'vitest';
import { createGrid } from './grid';
import { planPlayerRoute } from './playerPathing';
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
