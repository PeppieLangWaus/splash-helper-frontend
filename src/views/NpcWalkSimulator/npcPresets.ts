import { resolveNpcRanges } from '../../simulator/simulation';
import type { NpcSetup, SimulationSetup } from '../../simulator/simulation';

export const DEFAULT_NPC_COLOR = '#ea580c';

export type NpcPresetId = 'static' | 'default' | 'knight';

interface NpcPreset {
  id: NpcPresetId;
  label: string;
  color: string;
  ranges: Pick<NpcSetup, 'wanderRange' | 'maxRange' | 'aggressionRange'>;
}

export const NPC_PRESETS: readonly NpcPreset[] = [
  { id: 'static', label: 'Static', color: '#94a3b8', ranges: { wanderRange: 0, maxRange: 0, aggressionRange: 0 } },
  { id: 'default', label: 'Default', color: DEFAULT_NPC_COLOR, ranges: { wanderRange: 5, maxRange: undefined, aggressionRange: undefined } },
  { id: 'knight', label: 'Knight', color: '#c084fc', ranges: { wanderRange: 15, maxRange: undefined, aggressionRange: undefined } },
];

export function npcColorOf(npc: NpcSetup | undefined): string {
  return npc?.color ?? DEFAULT_NPC_COLOR;
}

export function withNpcColor(setup: SimulationSetup, npcIndex: number, color: string | undefined): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc || npc.color === color) return setup;
  const { color: removedColor, ...rest } = npc;
  void removedColor;
  const updated = color === undefined ? rest : { ...rest, color };
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? updated : existing)) };
}

export function withNpcPreset(setup: SimulationSetup, npcIndex: number, presetId: NpcPresetId): SimulationSetup {
  const preset = NPC_PRESETS.find((candidate) => candidate.id === presetId);
  const npc = setup.npcs[npcIndex];
  if (!preset || !npc) return setup;
  const withRanges = { ...npc, ...preset.ranges };
  return withNpcColor({ ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? withRanges : existing)) }, npcIndex, preset.color);
}

/** The preset whose ranges and colour the NPC currently has, if any. */
export function activeNpcPreset(npc: NpcSetup): NpcPresetId | null {
  const ranges = resolveNpcRanges(npc);
  const match = NPC_PRESETS.find((preset) => {
    const presetRanges = resolveNpcRanges({ spawn: npc.spawn, ...preset.ranges });
    return preset.color === npcColorOf(npc) && presetRanges.wanderRange === ranges.wanderRange && presetRanges.maxRange === ranges.maxRange && presetRanges.aggressionRange === ranges.aggressionRange;
  });
  return match?.id ?? null;
}
