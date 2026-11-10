import { describe, expect, it } from 'vitest';
import { CAST_EFFECT_TICKS, SPELL_COLORS, castPhase } from './drawSpells';

describe('castPhase', () => {
  it('flies for the first part of the landing tick, then bursts', () => {
    expect(castPhase(0, true)).toEqual({ flight: 0, impact: null });
    expect(castPhase(0.275, true)).toEqual({ flight: 0.5, impact: null });
    expect(castPhase(0.55, true)).toEqual({ flight: null, impact: 0 });
  });

  it('bursts at once for something thrown by hand', () => {
    expect(castPhase(0, false)).toEqual({ flight: null, impact: 0 });
  });

  it('finishes the burst exactly when the effect ends, and shows nothing outside it', () => {
    const nearEnd = castPhase(CAST_EFFECT_TICKS - 0.001, true)!;
    expect(nearEnd.impact).toBeGreaterThan(0.99);
    expect(castPhase(CAST_EFFECT_TICKS, true)).toBeNull();
    expect(castPhase(-0.1, true)).toBeNull();
  });
});

describe('spell colours', () => {
  it('gives every kind of attack its own colour', () => {
    const colours = Object.values(SPELL_COLORS);
    expect(new Set(colours).size).toBe(colours.length);
  });
});
