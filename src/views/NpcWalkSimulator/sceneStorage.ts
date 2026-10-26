import { decodeSharedState } from './shareLink';
import type { SharedState } from './shareLink';

export const SCENE_STORAGE_KEY = 'npcWalkSimulator.scene';

export type SceneStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function browserStorage(): SceneStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveScene(encoded: string, storage: SceneStorage | null = browserStorage()): void {
  try {
    storage?.setItem(SCENE_STORAGE_KEY, encoded);
  } catch {
    // Storage can be full or blocked; the scene then simply is not remembered.
  }
}

export function loadSavedScene(storage: SceneStorage | null = browserStorage()): SharedState | null {
  try {
    const encoded = storage?.getItem(SCENE_STORAGE_KEY);
    return encoded ? decodeSharedState(encoded) : null;
  } catch {
    return null;
  }
}

export function clearSavedScene(storage: SceneStorage | null = browserStorage()): void {
  try {
    storage?.removeItem(SCENE_STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
