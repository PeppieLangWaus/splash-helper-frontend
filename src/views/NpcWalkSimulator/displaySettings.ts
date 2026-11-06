import { ALL_OVERLAYS_VISIBLE } from './drawSimulation';
import type { NpcOverlayVisibility } from './drawSimulation';
import { MAX_PLANE } from './mapTiles';
import type { MapAnchor } from './mapTiles';

export const DISPLAY_STORAGE_KEY = 'npcWalkSimulator.display';

export interface MapSettings {
  enabled: boolean;
  anchor: MapAnchor;
}

export interface DisplaySettings {
  showBlockFlags: boolean;
  npcOverlays: NpcOverlayVisibility[];
  map: MapSettings;
}

export const DEFAULT_MAP_SETTINGS: MapSettings = { enabled: false, anchor: { x: 2661, y: 3303, plane: 0 } };

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = { showBlockFlags: false, npcOverlays: [], map: DEFAULT_MAP_SETTINGS };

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

function wholeNumberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) ? value : fallback;
}

function parseMap(value: unknown): MapSettings {
  const stored = typeof value === 'object' && value !== null ? (value as { enabled?: unknown; anchor?: Partial<Record<keyof MapAnchor, unknown>> | null }) : {};
  const anchor = stored.anchor ?? {};
  const fallback = DEFAULT_MAP_SETTINGS.anchor;
  return {
    enabled: stored.enabled === true,
    anchor: {
      x: Math.max(0, wholeNumberOr(anchor.x, fallback.x)),
      y: Math.max(0, wholeNumberOr(anchor.y, fallback.y)),
      plane: Math.min(MAX_PLANE, Math.max(0, wholeNumberOr(anchor.plane, fallback.plane))),
    },
  };
}

export function loadDisplaySettings(storage: DisplayStorage | null = browserStorage()): DisplaySettings {
  try {
    const encoded = storage?.getItem(DISPLAY_STORAGE_KEY);
    if (!encoded) return DEFAULT_DISPLAY_SETTINGS;
    const stored = JSON.parse(encoded) as { showBlockFlags?: unknown; npcOverlays?: unknown; map?: unknown };
    return {
      showBlockFlags: stored.showBlockFlags === true,
      npcOverlays: Array.isArray(stored.npcOverlays) ? stored.npcOverlays.map(parseOverlay) : [],
      map: parseMap(stored.map),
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
