import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { MAX_GRID_SIZE, MIN_GRID_SIZE, clampGridSize, resizeSetup } from './editorTools';

const setup: SimulationSetup = {
  width: 30,
  height: 30,
  blockedTiles: [{ x: 2, y: 2 }, { x: 25, y: 4 }],
  walls: [
    { x: 3, y: 3, side: 'east' },
    { x: 19, y: 5, side: 'east' },
    { x: 5, y: 19, side: 'north' },
    { x: 22, y: 22, side: 'north' },
  ],
  npcs: [{ spawn: { x: 25, y: 25 }, wanderRange: 5 }],
  players: [{ tile: { x: 4, y: 4 } }, { tile: { x: 28, y: 3 } }],
};

describe('clampGridSize', () => {
  it('keeps sizes between the minimum and maximum', () => {
    expect(clampGridSize(2)).toBe(MIN_GRID_SIZE);
    expect(clampGridSize(500)).toBe(MAX_GRID_SIZE);
    expect(clampGridSize(24.6)).toBe(25);
  });
});

describe('resizeSetup', () => {
  it('drops everything that falls outside a smaller grid', () => {
    const resized = resizeSetup(setup, 20, 20);

    expect(resized.width).toBe(20);
    expect(resized.height).toBe(20);
    expect(resized.blockedTiles).toEqual([{ x: 2, y: 2 }]);
    expect(resized.players).toEqual([{ tile: { x: 4, y: 4 } }]);
  });

  it('drops walls that would sit on or beyond the new outer boundary', () => {
    const resized = resizeSetup(setup, 20, 20);
    expect(resized.walls).toEqual([{ x: 3, y: 3, side: 'east' }]);
  });

  it('moves the NPC spawn back inside a smaller grid', () => {
    expect(resizeSetup(setup, 20, 15).npcs[0].spawn).toEqual({ x: 19, y: 14 });
  });

  it('keeps everything when the grid grows', () => {
    const resized = resizeSetup(setup, 40, 40);
    expect(resized.blockedTiles).toEqual(setup.blockedTiles);
    expect(resized.walls).toEqual(setup.walls);
    expect(resized.players).toEqual(setup.players);
    expect(resized.npcs[0].spawn).toEqual({ x: 25, y: 25 });
  });
});
