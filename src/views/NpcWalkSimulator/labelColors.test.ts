import { describe, expect, it } from 'vitest';
import {
  LABEL_COLORS_STORAGE_KEY,
  MAX_RECENT_LABEL_COLORS,
  loadRecentLabelColors,
  normalizeHexColor,
  saveRecentLabelColors,
  withRecentColor,
} from './labelColors';

function memoryStorage(initial?: string) {
  const items = new Map<string, string>(initial === undefined ? [] : [[LABEL_COLORS_STORAGE_KEY, initial]]);
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

describe('normalizeHexColor', () => {
  it('accepts three and six digit colours with or without the hash', () => {
    expect(normalizeHexColor('#FFAA00')).toBe('#ffaa00');
    expect(normalizeHexColor('fa0')).toBe('#ffaa00');
    expect(normalizeHexColor('  #0F8 ')).toBe('#00ff88');
  });

  it('rejects anything else', () => {
    expect(normalizeHexColor('')).toBeNull();
    expect(normalizeHexColor('#12')).toBeNull();
    expect(normalizeHexColor('#gggggg')).toBeNull();
    expect(normalizeHexColor('red')).toBeNull();
  });
});

describe('withRecentColor', () => {
  it('puts the newest first, drops duplicates and keeps five', () => {
    const recent = ['#000001', '#000002', '#000003', '#000004', '#000005'];
    expect(withRecentColor(recent, '#000003')).toEqual(['#000003', '#000001', '#000002', '#000004', '#000005']);
    const grown = withRecentColor(recent, '#000006');
    expect(grown).toHaveLength(MAX_RECENT_LABEL_COLORS);
    expect(grown[0]).toBe('#000006');
    expect(grown).not.toContain('#000005');
  });
});

describe('recent colour storage', () => {
  it('round-trips through storage', () => {
    const storage = memoryStorage();
    saveRecentLabelColors(['#112233', '#445566'], storage);
    expect(loadRecentLabelColors(storage)).toEqual(['#112233', '#445566']);
  });

  it('ignores corrupt or missing data', () => {
    expect(loadRecentLabelColors(memoryStorage('not json'))).toEqual([]);
    expect(loadRecentLabelColors(memoryStorage('{"a":1}'))).toEqual([]);
    expect(loadRecentLabelColors(memoryStorage(JSON.stringify(['#ABC', 5, 'nope', '#abc'])))).toEqual(['#aabbcc']);
    expect(loadRecentLabelColors(null)).toEqual([]);
  });
});
