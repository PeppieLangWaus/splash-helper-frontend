import { describe, expect, it } from 'vitest';
import { DEFAULT_WALK_RULES } from '../../simulator/rules';
import type { SimulationSetup } from '../../simulator/simulation';
import { SCENE_STORAGE_KEY, clearSavedScene, loadSavedScene, saveScene } from './sceneStorage';
import type { SceneStorage } from './sceneStorage';
import { encodeSharedState } from './shareLink';

function fakeStorage(initial: Record<string, string> = {}): SceneStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

const setup: SimulationSetup = {
  blockedTiles: [{ x: 1, y: 2 }],
  npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 12, y: 3 }, start: { x: 14, y: 3 } }],
  players: [{ tile: { x: 4, y: 4 }, speed: 1 }],
  rules: DEFAULT_WALK_RULES,
};

describe('scene storage', () => {
  it('remembers a scene and loads it back', () => {
    const storage = fakeStorage();
    saveScene(encodeSharedState({ setup, seed: 77, targetTile: { x: 2, y: 2 } }), storage);

    const loaded = loadSavedScene(storage);
    expect(loaded!.seed).toBe(77);
    expect(loaded!.targetTile).toEqual({ x: 2, y: 2 });
    expect(loaded!.setup.npcs).toHaveLength(2);
    expect(loaded!.setup.npcs[1].start).toEqual({ x: 14, y: 3 });
    expect(loaded!.setup.players[0].speed).toBe(1);
  });

  it('finds nothing when nothing has been saved', () => {
    expect(loadSavedScene(fakeStorage())).toBeNull();
    expect(loadSavedScene(null)).toBeNull();
  });

  it('ignores a saved value that is damaged', () => {
    expect(loadSavedScene(fakeStorage({ [SCENE_STORAGE_KEY]: 'not a scene' }))).toBeNull();
  });

  it('forgets the scene when cleared', () => {
    const storage = fakeStorage();
    saveScene(encodeSharedState({ setup, seed: 1, targetTile: null }), storage);
    clearSavedScene(storage);
    expect(storage.data[SCENE_STORAGE_KEY]).toBeUndefined();
    expect(loadSavedScene(storage)).toBeNull();
  });

  it('does not throw when storage refuses to write or read', () => {
    const broken: SceneStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => saveScene('x', broken)).not.toThrow();
    expect(loadSavedScene(broken)).toBeNull();
    expect(() => clearSavedScene(broken)).not.toThrow();
  });
});
