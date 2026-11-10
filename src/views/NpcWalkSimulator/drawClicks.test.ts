import { describe, expect, it } from 'vitest';
import { clickFrameAt } from './drawClicks';

describe('clickFrameAt', () => {
  it('steps through all four frames over the tick', () => {
    expect([0, 0.24, 0.25, 0.5, 0.75, 0.99].map(clickFrameAt)).toEqual([0, 0, 1, 2, 3, 3]);
  });

  it('holds the last frame once the tick is over', () => {
    expect(clickFrameAt(1)).toBe(3);
  });

  it('never goes before the first frame', () => {
    expect(clickFrameAt(-0.2)).toBe(0);
  });
});
