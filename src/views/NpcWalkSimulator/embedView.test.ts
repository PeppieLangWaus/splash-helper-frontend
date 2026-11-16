import { describe, expect, it } from 'vitest';
import { zoomedInBounds } from './embedView';

describe('zoomedInBounds', () => {
  it('keeps the centre and shrinks each side by the factor', () => {
    expect(zoomedInBounds({ minX: 0, maxX: 9, minY: 10, maxY: 29 }, 2)).toEqual({ minX: 2.5, maxX: 6.5, minY: 15, maxY: 24 });
  });

  it('leaves the bounds as they are at a factor of one', () => {
    const bounds = { minX: -3, maxX: 4, minY: 0, maxY: 6 };
    expect(zoomedInBounds(bounds, 1)).toEqual(bounds);
  });
});
