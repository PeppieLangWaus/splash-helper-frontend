import { describe, expect, it } from 'vitest';
import { resolveNpcRanges } from '../../simulator/simulation';
import type { SimulationSetup } from '../../simulator/simulation';
import { DEFAULT_NPC_COLOR, NPC_PRESETS, activeNpcPreset, npcColorOf, withNpcColor, withNpcPreset } from './npcPresets';

const setup: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 3, y: 3 } }], players: [] };

describe('NPC presets', () => {
  it('gives each preset its own colour', () => {
    expect(new Set(NPC_PRESETS.map((preset) => preset.color)).size).toBe(NPC_PRESETS.length);
  });

  it('makes a static NPC with every range at 0', () => {
    const npc = withNpcPreset(setup, 1, 'static').npcs[1];
    expect(resolveNpcRanges(npc)).toEqual({ wanderRange: 0, maxRange: 0, aggressionRange: 0 });
    expect(npcColorOf(npc)).not.toBe(DEFAULT_NPC_COLOR);
  });

  it('gives the default preset a wander range of 5 and the default colour', () => {
    const wide = withNpcPreset(setup, 0, 'knight');
    const npc = withNpcPreset(wide, 0, 'default').npcs[0];
    expect(resolveNpcRanges(npc).wanderRange).toBe(5);
    expect(npcColorOf(npc)).toBe(DEFAULT_NPC_COLOR);
  });

  it('gives the knight preset a wander range of 15', () => {
    expect(resolveNpcRanges(withNpcPreset(setup, 0, 'knight').npcs[0]).wanderRange).toBe(15);
  });

  it('leaves the other NPCs alone', () => {
    expect(withNpcPreset(setup, 0, 'knight').npcs[1]).toBe(setup.npcs[1]);
  });

  it('recognises the preset an NPC matches and none after a tweak', () => {
    const knight = withNpcPreset(setup, 0, 'knight');
    expect(activeNpcPreset(knight.npcs[0])).toBe('knight');
    expect(activeNpcPreset(withNpcColor(knight, 0, '#123456').npcs[0])).toBeNull();
  });
});

describe('withNpcColor', () => {
  it('sets and clears the colour', () => {
    const colored = withNpcColor(setup, 0, '#123456');
    expect(npcColorOf(colored.npcs[0])).toBe('#123456');
    expect(withNpcColor(colored, 0, undefined).npcs[0]).not.toHaveProperty('color');
  });
});
