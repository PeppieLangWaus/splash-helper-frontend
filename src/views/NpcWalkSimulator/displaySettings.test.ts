import { describe, expect, it } from 'vitest';
import { DEFAULT_DISPLAY_SETTINGS, DEFAULT_MAP_SETTINGS, DISPLAY_STORAGE_KEY, loadDisplaySettings, saveDisplaySettings, withoutOverlaysAt } from './displaySettings';
import { DEFAULT_NPC_OVERLAYS } from './drawSimulation';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

const HIDDEN_RANGES = { ...DEFAULT_NPC_OVERLAYS, wanderRange: false, maxRange: false };

describe('display settings storage', () => {
  it('starts from the defaults', () => {
    expect(loadDisplaySettings(memoryStorage())).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(loadDisplaySettings(null)).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('remembers what was saved', () => {
    const storage = memoryStorage();
    const settings = {
      showBlockFlags: true,
      showPlayerPaths: false,
      npcOverlays: [HIDDEN_RANGES, DEFAULT_NPC_OVERLAYS],
      map: { enabled: true, icons: false, anchor: { x: 3222, y: 3218, plane: 1 } },
    };
    saveDisplaySettings(settings, storage);
    expect(loadDisplaySettings(storage)).toEqual(settings);
  });

  it('falls back to the defaults for unreadable data', () => {
    expect(loadDisplaySettings(memoryStorage({ [DISPLAY_STORAGE_KEY]: '{not json' }))).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });

  it('shows any overlay the stored data does not say to hide', () => {
    const storage = memoryStorage({ [DISPLAY_STORAGE_KEY]: JSON.stringify({ npcOverlays: [{ wanderRange: false, maxRange: 'no' }, null] }) });
    expect(loadDisplaySettings(storage).npcOverlays).toEqual([{ ...DEFAULT_NPC_OVERLAYS, wanderRange: false }, DEFAULT_NPC_OVERLAYS]);
  });

  it('keeps the true tile hidden unless it was saved as shown', () => {
    const stored = { npcOverlays: [{ wanderRange: false }, { trueTile: true }, { trueTile: 'yes' }] };
    const storage = memoryStorage({ [DISPLAY_STORAGE_KEY]: JSON.stringify(stored) });
    expect(loadDisplaySettings(storage).npcOverlays.map((overlay) => overlay.trueTile)).toEqual([false, true, false]);
  });

  it('keeps valid map settings and replaces the rest with the defaults', () => {
    const stored = { map: { enabled: 'yes', anchor: { x: 1.5, y: -4, plane: 9 } } };
    const storage = memoryStorage({ [DISPLAY_STORAGE_KEY]: JSON.stringify(stored) });
    expect(loadDisplaySettings(storage).map).toEqual({
      enabled: false,
      icons: true,
      anchor: { x: DEFAULT_MAP_SETTINGS.anchor.x, y: 0, plane: 3 },
    });
  });
});

describe('map icons setting', () => {
  it('shows the icons unless it was saved as hidden', () => {
    const stored = (icons: unknown) => memoryStorage({ [DISPLAY_STORAGE_KEY]: JSON.stringify({ map: { icons } }) });
    expect(loadDisplaySettings(stored(false)).map.icons).toBe(false);
    expect(loadDisplaySettings(stored('no')).map.icons).toBe(true);
    expect(loadDisplaySettings(stored(undefined)).map.icons).toBe(true);
  });
});

describe('withoutOverlaysAt', () => {
  it('keeps the settings of the NPCs that remain', () => {
    const second = { ...DEFAULT_NPC_OVERLAYS, destination: false };
    expect(withoutOverlaysAt([HIDDEN_RANGES, second, DEFAULT_NPC_OVERLAYS], [0])).toEqual([second, DEFAULT_NPC_OVERLAYS]);
  });
});
