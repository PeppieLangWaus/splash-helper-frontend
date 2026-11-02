import type { SimulationSetup, TileLabel } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';

export const MAX_LABEL_LENGTH = 40;
export const MAX_TILE_LABELS = 200;
const MAX_ALWAYS_SHOWN_LENGTH = 2;

export function normalizeLabel(text: string): string {
  return text.trim().slice(0, MAX_LABEL_LENGTH);
}

export function isShownAlways(text: string): boolean {
  return text.length <= MAX_ALWAYS_SHOWN_LENGTH;
}

export function tileLabelAt(setup: SimulationSetup, tile: Tile): string | undefined {
  return (setup.tileLabels ?? []).find((label) => sameTile(label, tile))?.text;
}

export function withTileLabel(setup: SimulationSetup, tile: Tile, text: string): SimulationSetup {
  const label = normalizeLabel(text);
  const labels = setup.tileLabels ?? [];
  const existing = labels.find((candidate) => sameTile(candidate, tile));
  if (label === '') return existing ? { ...setup, tileLabels: labels.filter((candidate) => candidate !== existing) } : setup;
  if (existing?.text === label) return setup;
  if (!existing && labels.length >= MAX_TILE_LABELS) return setup;
  const placed: TileLabel = { x: tile.x, y: tile.y, text: label };
  return { ...setup, tileLabels: existing ? labels.map((candidate) => (candidate === existing ? placed : candidate)) : [...labels, placed] };
}

export function withoutTileLabel(setup: SimulationSetup, tile: Tile): SimulationSetup {
  return withTileLabel(setup, tile, '');
}

export function withNpcLabel(setup: SimulationSetup, npcIndex: number, text: string): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc) return setup;
  const label = normalizeLabel(text);
  if ((npc.label ?? '') === label) return setup;
  const { label: removed, ...rest } = npc;
  void removed;
  const updated = label === '' ? rest : { ...rest, label };
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? updated : existing)) };
}
