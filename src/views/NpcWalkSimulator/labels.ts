import type { SimulationSetup, TileLabel } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { normalizeHexColor } from './labelColors';

export const MAX_LABEL_LENGTH = 40;
export const MAX_TILE_LABELS = 200;
const MAX_ALWAYS_SHOWN_LENGTH = 3;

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
  const color = resolvedColor(existing?.color, colorChange);
  if (existing?.text === label && existing.color === color) return setup;
  if (!existing && labels.length >= MAX_TILE_LABELS) return setup;
  const placed: TileLabel = { x: tile.x, y: tile.y, text: label, ...(color ? { color } : {}) };
  return { ...setup, tileLabels: existing ? labels.map((candidate) => (candidate === existing ? placed : candidate)) : [...labels, placed] };
}

export function withoutTileLabel(setup: SimulationSetup, tile: Tile): SimulationSetup {
  const labels = setup.tileLabels ?? [];
  return labels.some((label) => sameTile(label, tile)) ? { ...setup, tileLabels: labels.filter((label) => !sameTile(label, tile)) } : setup;
}

/** Puts `text` on the tile, or takes the label off again when the tile already carries exactly that text. */
export function withTileLabelToggled(setup: SimulationSetup, tile: Tile, text: string): SimulationSetup {
  return tileLabelAt(setup, tile) === normalizeLabel(text) ? withoutTileLabel(setup, tile) : withTileLabel(setup, tile, text);
}

/** The creature `text` labels: `label` and `labelColor` live on the NPC or player themselves. */
export interface LabelOwner {
  kind: 'npc' | 'player';
  index: number;
}

type Labelled = { label?: string; labelColor?: string };

function relabelled<T extends Labelled>(creature: T, text: string, colorChange: LabelColorChange): T {
  const label = normalizeLabel(text);
  const color = label === '' ? undefined : resolvedColor(creature.labelColor, colorChange);
  if ((creature.label ?? '') === label && creature.labelColor === color) return creature;
  const { label: removedLabel, labelColor: removedColor, ...rest } = creature;
  void removedLabel;
  void removedColor;
  return (label === '' ? rest : { ...rest, label, ...(color ? { labelColor: color } : {}) }) as T;
}

function replacedAt<T>(items: T[], index: number, replacement: T): T[] {
  return items.map((existing, position) => (position === index ? replacement : existing));
}

export function creatureOf(setup: SimulationSetup, { kind, index }: LabelOwner): Labelled | undefined {
  return kind === 'npc' ? setup.npcs[index] : setup.players[index];
}

export function withActorLabel(setup: SimulationSetup, owner: LabelOwner, text: string, colorChange?: LabelColorChange): SimulationSetup {
  const creature = creatureOf(setup, owner);
  if (!creature) return setup;
  if (owner.kind === 'npc') {
    const updated = relabelled(setup.npcs[owner.index], text, colorChange);
    return updated === creature ? setup : { ...setup, npcs: replacedAt(setup.npcs, owner.index, updated) };
  }
  const updated = relabelled(setup.players[owner.index], text, colorChange);
  return updated === creature ? setup : { ...setup, players: replacedAt(setup.players, owner.index, updated) };
}

export function withNpcLabel(setup: SimulationSetup, npcIndex: number, text: string, colorChange?: LabelColorChange): SimulationSetup {
  return withActorLabel(setup, { kind: 'npc', index: npcIndex }, text, colorChange);
}

export function withPlayerLabel(setup: SimulationSetup, playerIndex: number, text: string, colorChange?: LabelColorChange): SimulationSetup {
  return withActorLabel(setup, { kind: 'player', index: playerIndex }, text, colorChange);
}
