import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { focusTileBounds } from './focusRegion';

const base: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 } }], players: [] };

describe('focusTileBounds', () => {
  it('surrounds the NPC by its aggression range plus a margin', () => {
    expect(focusTileBounds(base)).toEqual({ minX: -11, maxX: 11, minY: -11, maxY: 11 });
  });

  it('grows to include far-away players, obstacles and walls', () => {
    const bounds = focusTileBounds({
      ...base,
      players: [{ tile: { x: 30, y: 2 } }],
      blockedTiles: [{ x: -25, y: 4 }],
      walls: [{ x: 3, y: -40, side: 'north' }],
    });
    expect(bounds.maxX).toBe(31);
    expect(bounds.minX).toBe(-25);
    expect(bounds.minY).toBe(-40);
  });

  it('falls back to a small box around the origin when there is no NPC', () => {
    expect(focusTileBounds({ blockedTiles: [], npcs: [], players: [] })).toEqual({ minX: -10, maxX: 10, minY: -10, maxY: 10 });
  });
});
