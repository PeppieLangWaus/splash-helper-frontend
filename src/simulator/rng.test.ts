import { describe, expect, it } from 'vitest';
import { createRng, deriveSeed, randomInt } from './rng';

describe('createRng', () => {
  it('repeats the same sequence for the same seed', () => {
    const first = createRng(42);
    const second = createRng(42);
    expect(Array.from({ length: 5 }, first)).toEqual(Array.from({ length: 5 }, second));
  });

  it('differs between seeds', () => {
    expect(createRng(1)()).not.toEqual(createRng(2)());
  });

  it('stays within [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('randomInt', () => {
  it('covers both inclusive bounds', () => {
    const rng = createRng(3);
    const seen = new Set(Array.from({ length: 500 }, () => randomInt(rng, 100, 150)));
    expect(seen.has(100)).toBe(true);
    expect(seen.has(150)).toBe(true);
    expect([...seen].every((value) => value >= 100 && value <= 150)).toBe(true);
  });
});

describe('deriveSeed', () => {
  it('gives each run its own seed', () => {
    expect(new Set([0, 1, 2, 3].map((run) => deriveSeed(99, run))).size).toBe(4);
  });
});
