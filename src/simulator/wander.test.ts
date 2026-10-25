import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import { pickWanderDestination } from './wander';

const bounds = { minX: 10, maxX: 20, minY: 10, maxY: 20 };

describe('pickWanderDestination', () => {
  it('picks every tile in the range with equal likelihood', () => {
    const rng = createRng(11);
    const counts = new Map<string, number>();
    const samples = 121 * 400;
    for (let i = 0; i < samples; i++) {
      const destination = pickWanderDestination({ rng, current: { x: 0, y: 0 }, size: 1, bounds });
      const key = `${destination?.x},${destination?.y}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    expect(counts.size).toBe(121);
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(300);
      expect(count).toBeLessThan(500);
    }
  });

  it('never picks outside the range', () => {
    const rng = createRng(3);
    for (let i = 0; i < 2000; i++) {
      const destination = pickWanderDestination({ rng, current: { x: 0, y: 0 }, size: 1, bounds });
      expect(destination!.x).toBeGreaterThanOrEqual(10);
      expect(destination!.x).toBeLessThanOrEqual(20);
      expect(destination!.y).toBeGreaterThanOrEqual(10);
      expect(destination!.y).toBeLessThanOrEqual(20);
    }
  });

  it('returns nothing when the pick is the tile it already stands on', () => {
    const single = { minX: 4, maxX: 4, minY: 4, maxY: 4 };
    expect(pickWanderDestination({ rng: createRng(1), current: { x: 4, y: 4 }, size: 1, bounds: single })).toBeNull();
  });

  it('keeps a larger NPC fully inside the range', () => {
    const rng = createRng(8);
    for (let i = 0; i < 500; i++) {
      const destination = pickWanderDestination({ rng, current: { x: 0, y: 0 }, size: 2, bounds });
      expect(destination!.x).toBeLessThanOrEqual(19);
      expect(destination!.y).toBeLessThanOrEqual(19);
    }
  });
});
