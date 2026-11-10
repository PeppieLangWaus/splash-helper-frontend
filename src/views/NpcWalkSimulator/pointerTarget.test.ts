import { describe, expect, it } from 'vitest';
import { CELL_SIZE } from './drawSimulation';
import { pointerTargetFromWorldPoint } from './pointerTarget';

/** A point inside tile (2, 3), given as the fraction across it from the west and from the south. */
function pointInTile(fromWest: number, fromSouth: number) {
  return pointerTargetFromWorldPoint((2 + fromWest) * CELL_SIZE, -(3 + fromSouth) * CELL_SIZE);
}

describe('pointerTargetFromWorldPoint edges', () => {
  it('names the tile\'s own north and east sides as edges stored on that tile', () => {
    expect(pointInTile(0.5, 0.95).nearestEdge).toEqual({ x: 2, y: 3, side: 'north' });
    expect(pointInTile(0.95, 0.5).nearestEdge).toEqual({ x: 2, y: 3, side: 'east' });
  });

  it('names the tile\'s own south and west sides as the neighbours\' edges, standing in this tile', () => {
    expect(pointInTile(0.5, 0.05).nearestEdge).toEqual({ x: 2, y: 2, side: 'north', farSide: true });
    expect(pointInTile(0.05, 0.5).nearestEdge).toEqual({ x: 1, y: 3, side: 'east', farSide: true });
  });

  it('is only near an edge close to the tile\'s side', () => {
    expect(pointInTile(0.5, 0.05).isNearEdge).toBe(true);
    expect(pointInTile(0.5, 0.5).isNearEdge).toBe(false);
  });
});
