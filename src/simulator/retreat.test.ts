import { describe, expect, it } from 'vitest';
import { createGrid } from './grid';
import { nextRetreatStep, retreatDirection } from './retreat';

const bounds = { minX: 0, maxX: 20, minY: 0, maxY: 20 };

describe('retreatDirection', () => {
  it('runs straight away when the attacker shares an axis', () => {
    expect(retreatDirection({ x: 5, y: 5 }, { x: 5, y: 9 })).toEqual({ x: 0, y: -1 });
    expect(retreatDirection({ x: 5, y: 5 }, { x: 1, y: 5 })).toEqual({ x: 1, y: 0 });
  });

  it('runs diagonally away otherwise', () => {
    expect(retreatDirection({ x: 5, y: 5 }, { x: 8, y: 9 })).toEqual({ x: -1, y: -1 });
    expect(retreatDirection({ x: 5, y: 5 }, { x: 2, y: 1 })).toEqual({ x: 1, y: 1 });
  });

  it('goes south-west when the attacker stands on the NPC', () => {
    expect(retreatDirection({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: -1, y: -1 });
  });
});

describe('nextRetreatStep', () => {
  const grid = createGrid(30, 30, []);

  it('steps straight away from an attacker on the same axis', () => {
    expect(nextRetreatStep(grid, { x: 5, y: 5 }, 1, { x: 5, y: 9 }, bounds)).toEqual({ x: 5, y: 4 });
  });

  it('stops at the edge of the range when running straight', () => {
    const edge = { ...bounds, minY: 5 };
    expect(nextRetreatStep(grid, { x: 5, y: 5 }, 1, { x: 5, y: 9 }, edge)).toBeNull();
  });

  it('slides along the edge of the range while running diagonally', () => {
    const edge = { ...bounds, minY: 5 };
    expect(nextRetreatStep(grid, { x: 5, y: 5 }, 1, { x: 9, y: 9 }, edge)).toEqual({ x: 4, y: 5 });
  });

  it('stops in a corner', () => {
    const corner = { ...bounds, minX: 5, minY: 5 };
    expect(nextRetreatStep(grid, { x: 5, y: 5 }, 1, { x: 9, y: 9 }, corner)).toBeNull();
  });

  it('is stopped by a wall between tiles', () => {
    const walled = createGrid(30, 30, [], [{ x: 5, y: 4, side: 'north' }]);
    expect(nextRetreatStep(walled, { x: 5, y: 5 }, 1, { x: 5, y: 9 }, bounds)).toBeNull();
  });
});
