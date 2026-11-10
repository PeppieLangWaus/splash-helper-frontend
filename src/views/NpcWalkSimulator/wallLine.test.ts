import { describe, expect, it } from 'vitest';
import { CELL_SIZE } from './drawSimulation';
import { brushLine, isEmptyBrushLine, snapBrushEnd, vertexFromWorldPoint } from './wallLine';

describe('vertexFromWorldPoint', () => {
  it('rounds to the nearest tile corner, with north up', () => {
    expect(vertexFromWorldPoint(CELL_SIZE * 3.4, -CELL_SIZE * 2.6)).toEqual({ x: 3, y: 3 });
    expect(vertexFromWorldPoint(-CELL_SIZE * 1.6, CELL_SIZE * 0.4)).toEqual({ x: -2, y: 0 });
  });
});

describe('snapBrushEnd', () => {
  const origin = { x: 0, y: 0 };

  it('snaps shallow drags to horizontal and steep drags to vertical', () => {
    expect(snapBrushEnd(origin, { x: 6, y: 2 })).toEqual({ x: 6, y: 0 });
    expect(snapBrushEnd(origin, { x: -1, y: -5 })).toEqual({ x: 0, y: -5 });
  });

  it('snaps drags near 45 degrees to a true diagonal', () => {
    expect(snapBrushEnd(origin, { x: 4, y: 5 })).toEqual({ x: 5, y: 5 });
    expect(snapBrushEnd(origin, { x: 4, y: 3 })).toEqual({ x: 4, y: 4 });
    expect(snapBrushEnd(origin, { x: -3, y: 4 })).toEqual({ x: -4, y: 4 });
  });

  it('keeps going toward the pointer in each of the four diagonal directions', () => {
    expect(snapBrushEnd({ x: 2, y: 2 }, { x: 6, y: -2 })).toEqual({ x: 6, y: -2 });
    expect(snapBrushEnd({ x: 2, y: 2 }, { x: -2, y: -2 })).toEqual({ x: -2, y: -2 });
  });
});

describe('brushLine side', () => {
  const line = (end: { x: number; y: number }, pointer?: { x: number; y: number }) => brushLine({ x: 1, y: 3 }, end, pointer).edges;

  it('stands in the row below a horizontal line unless the pointer is above it', () => {
    expect(line({ x: 3, y: 3 }, { x: CELL_SIZE * 2, y: -CELL_SIZE * 3 + 4 })).toEqual([
      { x: 1, y: 2, side: 'north' },
      { x: 2, y: 2, side: 'north' },
    ]);
    expect(line({ x: 3, y: 3 }, { x: CELL_SIZE * 2, y: -CELL_SIZE * 3 - 4 })).toEqual([
      { x: 1, y: 2, side: 'north', farSide: true },
      { x: 2, y: 2, side: 'north', farSide: true },
    ]);
  });

  it('stands in the column left of a vertical line unless the pointer is right of it', () => {
    expect(line({ x: 1, y: 5 }, { x: CELL_SIZE - 4, y: -CELL_SIZE * 4 })).toEqual([
      { x: 0, y: 3, side: 'east' },
      { x: 0, y: 4, side: 'east' },
    ]);
    expect(line({ x: 1, y: 5 }, { x: CELL_SIZE + 4, y: -CELL_SIZE * 4 })).toEqual([
      { x: 0, y: 3, side: 'east', farSide: true },
      { x: 0, y: 4, side: 'east', farSide: true },
    ]);
  });

  it('stands in the near tile when no pointer is given', () => {
    expect(line({ x: 2, y: 3 })).toEqual([{ x: 1, y: 2, side: 'north' }]);
  });
});

describe('brushLine', () => {
  it('lays a horizontal run of edges along the north side of the row below the corner line', () => {
    expect(brushLine({ x: 1, y: 3 }, { x: 4, y: 4 })).toEqual({
      edges: [
        { x: 1, y: 2, side: 'north' },
        { x: 2, y: 2, side: 'north' },
        { x: 3, y: 2, side: 'north' },
      ],
      diagonals: [],
    });
  });

  it('lays a vertical run along the east side of the column left of the corner line', () => {
    expect(brushLine({ x: 5, y: 0 }, { x: 5, y: 3 }).edges).toEqual([
      { x: 4, y: 0, side: 'east' },
      { x: 4, y: 1, side: 'east' },
      { x: 4, y: 2, side: 'east' },
    ]);
  });

  it('draws the same straight wall in either direction', () => {
    const forward = brushLine({ x: 0, y: 0 }, { x: 4, y: 1 }).edges.map((edge) => edge.x).sort();
    const backward = brushLine({ x: 4, y: 1 }, { x: 0, y: 0 }).edges.map((edge) => edge.x).sort();
    expect(forward).toEqual([0, 1, 2, 3]);
    expect(backward).toEqual([0, 1, 2, 3]);
  });

  it('lays rising diagonals as slash tiles, one per tile crossed', () => {
    expect(brushLine({ x: 0, y: 0 }, { x: 3, y: 3 })).toEqual({
      edges: [],
      diagonals: [
        { x: 0, y: 0, orientation: 'slash' },
        { x: 1, y: 1, orientation: 'slash' },
        { x: 2, y: 2, orientation: 'slash' },
      ],
    });
  });

  it('lays falling diagonals as backslash tiles', () => {
    expect(brushLine({ x: 0, y: 3 }, { x: 3, y: 0 }).diagonals).toEqual([
      { x: 0, y: 2, orientation: 'backslash' },
      { x: 1, y: 1, orientation: 'backslash' },
      { x: 2, y: 0, orientation: 'backslash' },
    ]);
    expect(brushLine({ x: 3, y: 0 }, { x: 0, y: 3 }).diagonals.map((tile) => `${tile.x},${tile.y}`).sort()).toEqual([
      '0,2',
      '1,1',
      '2,0',
    ]);
  });

  it('draws leftward rising diagonals correctly', () => {
    const line = brushLine({ x: 3, y: 0 }, { x: 0, y: 3 });
    expect(line.diagonals.every((tile) => tile.orientation === 'backslash')).toBe(true);
    const down = brushLine({ x: 3, y: 3 }, { x: 0, y: 0 });
    expect(down.diagonals.every((tile) => tile.orientation === 'slash')).toBe(true);
  });

  it('draws nothing for a zero-length drag', () => {
    expect(isEmptyBrushLine(brushLine({ x: 2, y: 2 }, { x: 2, y: 2 }))).toBe(true);
    expect(isEmptyBrushLine(brushLine({ x: 2, y: 2 }, { x: 5, y: 2 }))).toBe(false);
  });
});
