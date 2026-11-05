import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { MAX_LABEL_LENGTH, MAX_TILE_LABELS, isShownAlways, normalizeLabel, tileLabelAt, withNpcLabel, withTileLabel, withoutTileLabel } from './labels';

const setup: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 3, y: 3 } }], players: [] };

describe('isShownAlways', () => {
  it('shows one and two character labels permanently and longer ones only on hover', () => {
    expect(isShownAlways('A')).toBe(true);
    expect(isShownAlways('b2')).toBe(true);
    expect(isShownAlways('abc')).toBe(false);
  });
});

describe('normalizeLabel', () => {
  it('trims and caps the length', () => {
    expect(normalizeLabel('  door  ')).toBe('door');
    expect(normalizeLabel('x'.repeat(MAX_LABEL_LENGTH + 10))).toHaveLength(MAX_LABEL_LENGTH);
  });
});

describe('tile labels', () => {
  it('adds, replaces and finds a label on a tile', () => {
    const added = withTileLabel(setup, { x: 2, y: -1 }, 'Bank');
    expect(tileLabelAt(added, { x: 2, y: -1 })).toBe('Bank');
    expect(tileLabelAt(added, { x: 2, y: 0 })).toBeUndefined();
    const replaced = withTileLabel(added, { x: 2, y: -1 }, 'A');
    expect(replaced.tileLabels).toEqual([{ x: 2, y: -1, text: 'A' }]);
  });

  it('removes the label when the text is empty', () => {
    const added = withTileLabel(setup, { x: 1, y: 1 }, 'X');
    expect(withTileLabel(added, { x: 1, y: 1 }, '  ').tileLabels).toEqual([]);
    expect(withoutTileLabel(added, { x: 1, y: 1 }).tileLabels).toEqual([]);
  });

  it('returns the same setup when nothing changes', () => {
    const added = withTileLabel(setup, { x: 1, y: 1 }, 'X');
    expect(withTileLabel(added, { x: 1, y: 1 }, 'X')).toBe(added);
    expect(withTileLabel(setup, { x: 1, y: 1 }, '')).toBe(setup);
  });

  it('refuses a new label past the limit but still edits existing ones', () => {
    const full = Array.from({ length: MAX_TILE_LABELS }, (_, x) => ({ x, y: 0, text: 'a' }));
    const crowded = { ...setup, tileLabels: full };
    expect(withTileLabel(crowded, { x: 0, y: 5 }, 'new')).toBe(crowded);
    expect(withTileLabel(crowded, { x: 0, y: 0 }, 'edited').tileLabels?.[0].text).toBe('edited');
  });
});

describe('npc labels', () => {
  it('sets and clears the label of one NPC', () => {
    const labelled = withNpcLabel(setup, 1, 'Knight');
    expect(labelled.npcs.map((npc) => npc.label)).toEqual([undefined, 'Knight']);
    const cleared = withNpcLabel(labelled, 1, '');
    expect('label' in cleared.npcs[1]).toBe(false);
  });

  it('ignores an NPC that does not exist and unchanged text', () => {
    expect(withNpcLabel(setup, 5, 'x')).toBe(setup);
    expect(withNpcLabel(withNpcLabel(setup, 0, 'a'), 0, 'a').npcs[0].label).toBe('a');
    const labelled = withNpcLabel(setup, 0, 'a');
    expect(withNpcLabel(labelled, 0, 'a')).toBe(labelled);
  });
});

describe('label colours', () => {
  it('sets, keeps and clears a tile label colour', () => {
    const coloured = withTileLabel(setup, { x: 1, y: 1 }, 'Bank', '#FF0000');
    expect(coloured.tileLabels).toEqual([{ x: 1, y: 1, text: 'Bank', color: '#ff0000' }]);
    expect(withTileLabel(coloured, { x: 1, y: 1 }, 'Vault').tileLabels?.[0].color).toBe('#ff0000');
    expect(withTileLabel(coloured, { x: 1, y: 1 }, 'Bank', null).tileLabels).toEqual([{ x: 1, y: 1, text: 'Bank' }]);
    expect(withTileLabel(coloured, { x: 1, y: 1 }, 'Bank', '#ff0000')).toBe(coloured);
    expect(withTileLabel(coloured, { x: 1, y: 1 }, 'Bank', 'nonsense')).toBe(coloured);
  });

  it('sets and clears an NPC label colour, dropping it with the label', () => {
    const coloured = withNpcLabel(setup, 0, 'Knight', '#00ff00');
    expect(coloured.npcs[0]).toMatchObject({ label: 'Knight', labelColor: '#00ff00' });
    expect(withNpcLabel(coloured, 0, 'Sticky').npcs[0].labelColor).toBe('#00ff00');
    expect('labelColor' in withNpcLabel(coloured, 0, 'Knight', null).npcs[0]).toBe(false);
    const removed = withNpcLabel(coloured, 0, '');
    expect('label' in removed.npcs[0] || 'labelColor' in removed.npcs[0]).toBe(false);
  });
});
