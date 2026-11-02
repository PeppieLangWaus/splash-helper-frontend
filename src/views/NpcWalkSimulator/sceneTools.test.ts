import { describe, expect, it } from 'vitest';
import { SCENE_TOOL_GROUPS, cycleVariant, groupForDigit, groupOfTool, paintToolFor, playerToolForKind } from './sceneTools';

describe('scene tools', () => {
  it('binds Ctrl + 1 to 6 to the six tool groups in order', () => {
    expect(['1', '2', '3', '4', '5', '6'].map((digit) => groupForDigit(digit)?.id)).toEqual(['selection', 'wall', 'obstacle', 'npc', 'player', 'label']);
    expect(groupForDigit('7')).toBeUndefined();
  });

  it('cycles through a group’s options and wraps in both directions', () => {
    expect(cycleVariant('full-wall', 1)).toBe('low-wall');
    expect(cycleVariant('door', 1)).toBe('full-wall');
    expect(cycleVariant('full-wall', -1)).toBe('door');
    expect(cycleVariant('select', 1)).toBe('move');
  });

  it('gives every tool exactly one group', () => {
    const ids = SCENE_TOOL_GROUPS.flatMap((group) => group.variants.map((variant) => variant.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(groupOfTool(id).variants.some((variant) => variant.id === id)).toBe(true);
  });

  it('maps player kinds back to their tool', () => {
    expect(playerToolForKind('blocker', false)).toBe('blocker');
    expect(playerToolForKind('regular', true)).toBe('splasher');
    expect(playerToolForKind('regular', false)).toBe('player');
  });

  it('only paints with the tools that place things directly', () => {
    expect(paintToolFor('low-wall')).toBe('wall');
    expect(paintToolFor('select')).toBeNull();
    expect(paintToolFor('npc-path')).toBeNull();
    expect(paintToolFor('label')).toBeNull();
  });
});
