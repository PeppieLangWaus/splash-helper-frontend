import { describe, expect, it } from 'vitest';
import { DEFAULT_DISPLAY_SETTINGS, DISPLAY_STORAGE_KEY, loadDisplaySettings, saveDisplaySettings, withoutOverlaysAt } from './displaySettings';
import { ALL_OVERLAYS_VISIBLE } from './drawSimulation';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

const HIDDEN_RANGES = { ...ALL_OVERLAYS_VISIBLE, wanderRange: false, maxRange: false };

describe('display settings storage', () => {
  it('starts from the defaults', () => {
    expect(loadDisplaySettings(memoryStorage())).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(loadDisplaySettings(null)).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('remembers what was saved', () => {
    const storage = memoryStorage();
    const settings = { showBlockFlags: true, npcOverlays: [HIDDEN_RANGES, ALL_OVERLAYS_VISIBLE] };
    saveDisplaySettings(settings, storage);
    expect(loadDisplaySettings(storage)).toEqual(settings);
  });

  it('falls back to the defaults for unreadable data', () => {
    expect(loadDisplaySettings(memoryStorage({ [DISPLAY_STORAGE_KEY]: '{not json' }))).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('shows any overlay the stored data does not say to hide', () => {
    const storage = memoryStorage({ [DISPLAY_STORAGE_KEY]: JSON.stringify({ npcOverlays: [{ wanderRange: false, maxRange: 'no' }, null] }) });
    expect(loadDisplaySettings(storage).npcOverlays).toEqual([{ ...ALL_OVERLAYS_VISIBLE, wanderRange: false }, ALL_OVERLAYS_VISIBLE]);
  });
});

describe('withoutOverlaysAt', () => {
  it('keeps the settings of the NPCs that remain', () => {
    const second = { ...ALL_OVERLAYS_VISIBLE, destination: false };
    expect(withoutOverlaysAt([HIDDEN_RANGES, second, ALL_OVERLAYS_VISIBLE], [0])).toEqual([second, ALL_OVERLAYS_VISIBLE]);
  });
});
