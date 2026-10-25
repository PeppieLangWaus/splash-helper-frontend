import { describe, expect, it } from 'vitest';
import { CELL_SIZE } from './drawSimulation';
import { snapToAxis, vertexFromWorldPoint, wallLineEdges } from './wallLine';

describe('vertexFromWorldPoint', () => {
  it('rounds to the nearest tile corner, with north up', () => {
    expect(vertexFromWorldPoint(CELL_SIZE * 3.4, -CELL_SIZE * 2.6)).toEqual({ x: 3, y: 3 });
    expect(vertexFromWorldPoint(-CELL_SIZE * 1.6, CELL_SIZE * 0.4)).toEqual({ x: -2, y: 0 });
  });
});

describe('snapToAxis', () => {
  it('keeps the longer axis and flattens the other one', () => {
    expect(snapToAxis({ x: 0, y: 0 }, { x: 5, y: 2 })).toEqual({ x: 5, y: 0 });
    expect(snapToAxis({ x: 0, y: 0 }, { x: -1, y: -4 })).toEqual({ x: 0, y: -4 });
  });

  it('prefers horizontal on a perfect diagonal', () => {
    expect(snapToAxis({ x: 2, y: 2 }, { x: 6, y: 6 })).toEqual({ x: 6, y: 2 });
  });
});

describe('wallLineEdges', () => {
  it('lays a horizontal run along the north side of the row below the corner line, even when the drag drifts', () => {
    expect(wallLineEdges({ x: 1, y: 3 }, { x: 4, y: 4 })).toEqual([
      { x: 1, y: 2, side: 'north' },
      { x: 2, y: 2, side: 'north' },
      { x: 3, y: 2, side: 'north' },
    ]);
  });

  it('lays a vertical run along the east side of the column left of the corner line', () => {
    expect(wallLineEdges({ x: 5, y: 0 }, { x: 5, y: 3 })).toEqual([
      { x: 4, y: 0, side: 'east' },
      { x: 4, y: 1, side: 'east' },
      { x: 4, y: 2, side: 'east' },
    ]);
  });

  it('draws the same wall in either direction', () => {
    const forward = wallLineEdges({ x: 0, y: 0 }, { x: 4, y: 1 });
    const backward = wallLineEdges({ x: 4, y: 1 }, { x: 0, y: 0 });
    expect(forward.map((edge) => edge.x).sort()).toEqual([0, 1, 2, 3]);
    expect(backward.map((edge) => edge.x).sort()).toEqual([0, 1, 2, 3]);
  });

  it('draws nothing for a zero-length drag', () => {
    expect(wallLineEdges({ x: 2, y: 2 }, { x: 2, y: 2 })).toEqual([]);
  });

  it('snaps a diagonal drag to a straight line', () => {
    expect(wallLineEdges({ x: 0, y: 0 }, { x: 3, y: 3 }).every((edge) => edge.side === 'north')).toBe(true);
  });
});
