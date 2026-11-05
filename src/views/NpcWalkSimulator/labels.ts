import type { SimulationSetup, TileLabel } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { normalizeHexColor } from './labelColors';

export const MAX_LABEL_LENGTH = 40;
export const MAX_TILE_LABELS = 200;
const MAX_ALWAYS_SHOWN_LENGTH = 2;

/** How a label's border colour changes: undefined keeps the current one, null returns to the default, text sets a hex colour. */
export type LabelColorChange = string | null | undefined;

export function normalizeLabel(text: string): string {
  return text.trim().slice(0, MAX_LABEL_LENGTH);
}

export function isShownAlways(text: string): boolean {
  return text.length <= MAX_ALWAYS_SHOWN_LENGTH;
}

function resolvedColor(current: string | undefined, change: LabelColorChange): string | undefined {
  if (change === undefined) return current;
  if (change === null) return undefined;
  return normalizeHexColor(change) ?? current;
}

export function tileLabelEntryAt(setup: SimulationSetup, tile: Tile): TileLabel | undefined {
  return (setup.tileLabels ?? []).find((label) => sameTile(label, tile));
}

export function tileLabelAt(setup: SimulationSetup, tile: Tile): string | undefined {
  return tileLabelEntryAt(setup, tile)?.text;
}

export function withTileLabel(setup: SimulationSetup, tile: Tile, text: string, colorChange?: LabelColorChange): SimulationSetup {
  const label = normalizeLabel(text);
  const labels = setup.tileLabels ?? [];
  const existing = labels.find((candidate) => sameTile(candidate, tile));
  if (label === '') return existing ? { ...setup, tileLabels: labels.filter((candidate) => candidate !== existing) } : setup;
  const color = resolvedColor(existing?.color, colorChange);
  if (existing?.text === label && existing.color === color) return setup;
  if (!existing && labels.length >= MAX_TILE_LABELS) return setup;
  const placed: TileLabel = { x: tile.x, y: tile.y, text: label, ...(color ? { color } : {}) };
  return { ...setup, tileLabels: existing ? labels.map((candidate) => (candidate === existing ? placed : candidate)) : [...labels, placed] };
}

export function withoutTileLabel(setup: SimulationSetup, tile: Tile): SimulationSetup {
  return withTileLabel(setup, tile, '');
}

export function withNpcLabel(setup: SimulationSetup, npcIndex: number, text: string, colorChange?: LabelColorChange): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc) return setup;
  const label = normalizeLabel(text);
  const color = label === '' ? undefined : resolvedColor(npc.labelColor, colorChange);
  if ((npc.label ?? '') === label && npc.labelColor === color) return setup;
  const { label: removedLabel, labelColor: removedColor, ...rest } = npc;
  void removedLabel;
  void removedColor;
  const updated = label === '' ? rest : { ...rest, label, ...(color ? { labelColor: color } : {}) };
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? updated : existing)) };
}
