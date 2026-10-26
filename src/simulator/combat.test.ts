import { describe, expect, it } from 'vitest';
import { isInMeleeRange, isWithinAggressionRange } from './combat';
import { createGrid } from './grid';

describe('isInMeleeRange', () => {
  const grid = createGrid([], [{ x: 5, y: 5, side: 'east' }]);

  it('needs orthogonal adjacency', () => {
    expect(isInMeleeRange(grid, { x: 10, y: 10 }, { x: 10, y: 11 }, 1)).toBe(true);
    expect(isInMeleeRange(grid, { x: 10, y: 10 }, { x: 11, y: 11 }, 1)).toBe(false);
    expect(isInMeleeRange(grid, { x: 10, y: 10 }, { x: 10, y: 13 }, 1)).toBe(false);
  });

  it('does not reach across a wall', () => {
    expect(isInMeleeRange(grid, { x: 6, y: 5 }, { x: 5, y: 5 }, 1)).toBe(false);
  });
});

describe('isWithinAggressionRange', () => {
  const spawn = { x: 20, y: 20 };

  it('reaches one tile past the max range straight out from each side', () => {
    expect(isWithinAggressionRange(spawn, { x: 28, y: 20 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 12, y: 20 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 20, y: 28 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 20, y: 12 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 29, y: 20 }, 7, 8)).toBe(false);
  });

  it('includes the whole max range square and the tiles beside its edges', () => {
    expect(isWithinAggressionRange(spawn, { x: 27, y: 27 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 28, y: 27 }, 7, 8)).toBe(true);
    expect(isWithinAggressionRange(spawn, { x: 27, y: 28 }, 7, 8)).toBe(true);
  });

  it('excludes the corner tiles past the max range square', () => {
    expect(isWithinAggressionRange(spawn, { x: 28, y: 28 }, 7, 8)).toBe(false);
    expect(isWithinAggressionRange(spawn, { x: 12, y: 12 }, 7, 8)).toBe(false);
    expect(isWithinAggressionRange(spawn, { x: 12, y: 28 }, 7, 8)).toBe(false);
  });
});
