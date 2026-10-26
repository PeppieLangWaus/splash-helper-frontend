import { COMPASS_DIRECTIONS } from './camera';
import type { CompassDirection } from './camera';

export const VIEW_TOP_STORAGE_KEY = 'npcWalkSimulator.viewTop';

type OrientationStorage = Pick<Storage, 'getItem' | 'setItem'>;

function browserStorage(): OrientationStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadViewTop(storage: OrientationStorage | null = browserStorage()): CompassDirection {
  try {
    const stored = storage?.getItem(VIEW_TOP_STORAGE_KEY);
    return COMPASS_DIRECTIONS.find((direction) => direction === stored) ?? 'north';
  } catch {
    return 'north';
  }
}

export function saveViewTop(top: CompassDirection, storage: OrientationStorage | null = browserStorage()): void {
  try {
    storage?.setItem(VIEW_TOP_STORAGE_KEY, top);
  } catch {
    // Without storage the orientation is simply not remembered.
  }
}
