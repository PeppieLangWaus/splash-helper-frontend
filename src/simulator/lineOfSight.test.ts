import { describe, expect, it } from 'vitest';
import { createGrid } from './grid';
import { hasLineOfSight, hasLineOfSightToFootprint } from './lineOfSight';

describe('hasLineOfSight', () => {
  const open = createGrid([]);

  it('sees across open ground in every direction', () => {
    const centre = { x: 15, y: 15 };
    for (const target of [
      { x: 25, y: 15 },
      { x: 5, y: 15 },
      { x: 15, y: 25 },
      { x: 15, y: 5 },
      { x: 24, y: 24 },
      { x: 6, y: 9 },
      { x: 20, y: 7 },
    ]) {
      expect(hasLineOfSight(open, centre, target)).toBe(true);
    }
  });

  it('sees its own tile', () => {
    expect(hasLineOfSight(open, { x: 3, y: 3 }, { x: 3, y: 3 })).toBe(true);
  });

  it('is blocked by an obstacle on the line but not by one beside it', () => {
    const grid = createGrid([{ x: 10, y: 5 }]);
    expect(hasLineOfSight(grid, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 5, y: 6 }, { x: 15, y: 6 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 15, y: 5 }, { x: 5, y: 5 })).toBe(false);
  });

  it('is blocked by an obstacle on a diagonal line', () => {
    const grid = createGrid([{ x: 8, y: 8 }]);
    expect(hasLineOfSight(grid, { x: 5, y: 5 }, { x: 12, y: 12 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 5, y: 5 }, { x: 12, y: 4 })).toBe(true);
  });

  it('is blocked by an edge wall it crosses, from either side', () => {
    const grid = createGrid([], [{ x: 9, y: 5, side: 'east' }]);
    expect(hasLineOfSight(grid, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 15, y: 5 }, { x: 5, y: 5 })).toBe(false);
  });

  it('is not blocked by a wall it only runs alongside', () => {
    const grid = createGrid([], [{ x: 9, y: 5, side: 'north' }]);
    expect(hasLineOfSight(grid, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(true);
    expect(hasLineOfSight(grid, { x: 5, y: 4 }, { x: 15, y: 4 })).toBe(true);
  });

  it('is blocked by a vertical-axis wall on a mostly vertical line', () => {
    const grid = createGrid([], [{ x: 15, y: 18, side: 'north' }]);
    expect(hasLineOfSight(grid, { x: 15, y: 15 }, { x: 15, y: 21 })).toBe(false);
    expect(hasLineOfSight(grid, { x: 16, y: 15 }, { x: 16, y: 21 })).toBe(true);
  });

  it('sees a larger target through any visible tile of its footprint', () => {
    const grid = createGrid([{ x: 10, y: 5 }]);
    expect(hasLineOfSightToFootprint(grid, { x: 5, y: 5 }, { x: 10, y: 5 }, 2)).toBe(true);
    expect(hasLineOfSightToFootprint(grid, { x: 5, y: 5 }, { x: 10, y: 5 }, 1)).toBe(false);
  });
});

describe('doors and line of sight', () => {
  it('is blocked by a closed door but not by an open one', () => {
    const closed = createGrid([], [], [{ x: 9, y: 5, side: 'east', open: false }]);
    const open = createGrid([], [], [{ x: 9, y: 5, side: 'east', open: true }]);
    expect(hasLineOfSight(closed, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
    expect(hasLineOfSight(open, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(true);
  });
});

describe('diagonal doors and line of sight', () => {
  it('is blocked by a closed diagonal door tile but not an open one', () => {
    const closed = createGrid([], [], [], [{ x: 9, y: 5, orientation: 'slash', open: false }]);
    const open = createGrid([], [], [], [{ x: 9, y: 5, orientation: 'slash', open: true }]);
    expect(hasLineOfSight(closed, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
    expect(hasLineOfSight(open, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(true);
  });
});

describe('low barriers and line of sight', () => {
  it('does not block sight, unlike a full wall on the same edge', () => {
    const barrier = createGrid([], [{ x: 9, y: 5, side: 'east', low: true }]);
    const wall = createGrid([], [{ x: 9, y: 5, side: 'east' }]);
    expect(hasLineOfSight(barrier, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(true);
    expect(hasLineOfSight(wall, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
  });

  it('does not block sight across a low diagonal wall tile', () => {
    const low = createGrid([], [], [], [], [{ x: 9, y: 5 }]);
    const full = createGrid([{ x: 9, y: 5 }]);
    expect(hasLineOfSight(low, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(true);
    expect(hasLineOfSight(full, { x: 5, y: 5 }, { x: 15, y: 5 })).toBe(false);
  });
});
