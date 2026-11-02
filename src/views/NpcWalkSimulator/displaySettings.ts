import { ALL_OVERLAYS_VISIBLE } from './drawSimulation';
import type { NpcOverlayVisibility } from './drawSimulation';

export const DISPLAY_STORAGE_KEY = 'npcWalkSimulator.display';

export interface DisplaySettings {
  showBlockFlags: boolean;
  npcOverlays: NpcOverlayVisibility[];
}

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = { showBlockFlags: false, npcOverlays: [] };

type DisplayStorage = Pick<Storage, 'getItem' | 'setItem'>;

const OVERLAY_KEYS = Object.keys(ALL_OVERLAYS_VISIBLE) as Array<keyof NpcOverlayVisibility>;

function browserStorage(): DisplayStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseOverlay(value: unknown): NpcOverlayVisibility {
  const stored = typeof value === 'object' && value !== null ? (value as Partial<Record<keyof NpcOverlayVisibility, unknown>>) : {};
  const overlay = { ...ALL_OVERLAYS_VISIBLE };
  for (const key of OVERLAY_KEYS) {
    if (typeof stored[key] === 'boolean') overlay[key] = stored[key];
  }
  return overlay;
}

export function loadDisplaySettings(storage: DisplayStorage | null = browserStorage()): DisplaySettings {
  try {
    const encoded = storage?.getItem(DISPLAY_STORAGE_KEY);
    if (!encoded) return DEFAULT_DISPLAY_SETTINGS;
    const stored = JSON.parse(encoded) as { showBlockFlags?: unknown; npcOverlays?: unknown };
    return {
      showBlockFlags: stored.showBlockFlags === true,
      npcOverlays: Array.isArray(stored.npcOverlays) ? stored.npcOverlays.map(parseOverlay) : [],
    };
  } catch {
    return DEFAULT_DISPLAY_SETTINGS;
  }
}

export function saveDisplaySettings(settings: DisplaySettings, storage: DisplayStorage | null = browserStorage()): void {
  try {
    storage?.setItem(DISPLAY_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Without storage the display settings are simply not remembered.
  }
}

export function withoutOverlaysAt(overlays: ReadonlyArray<NpcOverlayVisibility>, removedIndices: ReadonlyArray<number>): NpcOverlayVisibility[] {
  return overlays.filter((_, index) => !removedIndices.includes(index));
}
