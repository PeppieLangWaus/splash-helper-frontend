import { describe, expect, it } from 'vitest';
import { isInMeleeRange, isWithinAggressionRange, nearestMeleeTile } from './combat';
import { createGrid } from './grid';

describe('nearestMeleeTile', () => {
  const grid = createGrid(20, 20, []);

  it('picks the side of the attacker closest to the NPC', () => {
    expect(nearestMeleeTile(grid, { x: 10, y: 10 }, { x: 10, y: 3 })).toEqual({ x: 10, y: 9 });
    expect(nearestMeleeTile(grid, { x: 10, y: 10 }, { x: 15, y: 10 })).toEqual({ x: 11, y: 10 });
  });

  it('skips sides that are blocked by terrain or a wall', () => {
    const blocked = createGrid(20, 20, [{ x: 10, y: 9 }], [{ x: 10, y: 10, side: 'east' }]);
    expect(nearestMeleeTile(blocked, { x: 10, y: 10 }, { x: 10, y: 3 })).toEqual({ x: 9, y: 10 });
    expect(nearestMeleeTile(blocked, { x: 10, y: 10 }, { x: 15, y: 10 })).toEqual({ x: 10, y: 11 });
  });

  it('returns nothing when every side is blocked', () => {
    const boxed = createGrid(20, 20, [{ x: 9, y: 10 }, { x: 11, y: 10 }, { x: 10, y: 9 }, { x: 10, y: 11 }]);
    expect(nearestMeleeTile(boxed, { x: 10, y: 10 }, { x: 5, y: 5 })).toBeNull();
  });
});

describe('isInMeleeRange', () => {
  const grid = createGrid(20, 20, [], [{ x: 5, y: 5, side: 'east' }]);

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
