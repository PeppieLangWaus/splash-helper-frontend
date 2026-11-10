import type { EditorTool } from './editorTools';

export type SceneToolGroupId = 'selection' | 'wall' | 'obstacle' | 'npc' | 'player' | 'label';

export type SceneToolId =
  | 'select'
  | 'move'
  | 'full-wall'
  | 'low-wall'
  | 'door'
  | 'obstacle'
  | 'pillar'
  | 'npc'
  | 'npc-spawn'
  | 'npc-target'
  | 'npc-path'
  | 'player'
  | 'splasher'
  | 'blocker'
  | 'player-target'
  | 'player-path'
  | 'label';

export interface SceneToolVariant {
  id: SceneToolId;
  label: string;
  icon: string;
  hint: string;
}

export interface SceneToolGroup {
  id: SceneToolGroupId;
  label: string;
  icon: string;
  digit: string;
  variants: ReadonlyArray<SceneToolVariant>;
}

export const SCENE_TOOL_GROUPS: ReadonlyArray<SceneToolGroup> = [
  {
    id: 'selection',
    label: 'Selection',
    icon: 'arrow_selector_tool',
    digit: '1',
    variants: [
      { id: 'select', label: 'Select', icon: 'arrow_selector_tool', hint: 'Click or drag a box to select. Hold Ctrl and click to add to or remove from the selection.' },
      { id: 'move', label: 'Move', icon: 'drag_pan', hint: 'Drag anything to move it to another tile, edge or corner.' },
    ],
  },
  {
    id: 'wall',
    label: 'Wall',
    icon: 'fence',
    digit: '2',
    variants: [
      { id: 'full-wall', label: 'Full wall', icon: 'fence', hint: 'Drag along tile edges for straight walls or across tile corners for diagonal ones. Click near an edge or in a tile centre for a single piece. Blocks movement and line of sight.' },
      { id: 'low-wall', label: 'Low wall', icon: 'border_bottom', hint: 'Same brush as the full wall, but spells can be cast over it. Blocks movement and melee.' },
      { id: 'door', label: 'Door', icon: 'door_front', hint: 'Same brush as walls, but draws doors that swing open 90 degrees. Click an existing door to open or close it.' },
    ],
  },
  {
    id: 'obstacle',
    label: 'Obstacle',
    icon: 'crop_square',
    digit: '3',
    variants: [
      { id: 'obstacle', label: 'Obstacle', icon: 'crop_square', hint: 'A full tile that blocks movement and sight.' },
      { id: 'pillar', label: 'Pillar', icon: 'circle', hint: 'Click near a tile corner to add a pillar there, blocking the one diagonal step through it.' },
    ],
  },
  {
    id: 'npc',
    label: 'NPC',
    icon: 'smart_toy',
    digit: '4',
    variants: [
      { id: 'npc', label: 'Add / Move NPC', icon: 'smart_toy', hint: 'Click an empty tile to add an NPC. Drag an NPC to start it on another tile.' },
      { id: 'npc-spawn', label: 'Add / Move Spawn', icon: 'home_pin', hint: 'Click a tile to put the selected NPC’s spawn there, or drag a spawn marker. Ranges are measured from the spawn.' },
      { id: 'npc-target', label: 'Target', icon: 'flag', hint: 'Click an NPC, then click a player to make that NPC continually chase them while they are in its aggression range. Click the same player again to clear it.' },
      { id: 'npc-path', label: 'Path', icon: 'route', hint: 'Click tiles to send the selected NPC walking there on the tick chosen in the settings.' },
    ],
  },
  {
    id: 'player',
    label: 'Player',
    icon: 'person',
    digit: '5',
    variants: [
      { id: 'player', label: 'Player', icon: 'person', hint: 'A player that blocks the tile it stands on. Clicking an existing player selects it and switches to its type.' },
      { id: 'splasher', label: 'Splasher', icon: 'water_drop', hint: 'A player that splashes the selected NPC.' },
      { id: 'blocker', label: 'Blocker', icon: 'block', hint: 'A player that keeps re-setting the block flag on its tile.' },
      { id: 'player-target', label: 'Target', icon: 'my_location', hint: 'With a player selected, click an NPC to make that player splash it.' },
      { id: 'player-path', label: 'Path', icon: 'route', hint: 'With a player selected, click tiles to send it walking there on the tick chosen in the settings.' },
    ],
  },
  {
    id: 'label',
    label: 'Label',
    icon: 'label',
    digit: '6',
    variants: [
      { id: 'label', label: 'Label', icon: 'label', hint: 'Type the text in the settings, then click a tile, an NPC or a player to give it that label. Labels of up to three characters are always shown, longer ones when you hover. The text can be empty, which gives a plain tile marker. Click a tile again with the same text to remove its label; hold Shift to label the tile under an NPC or player instead of the creature.' },
    ],
  },
];

export const DEFAULT_VARIANT_BY_GROUP: Readonly<Record<SceneToolGroupId, SceneToolId>> = {
  selection: 'select',
  wall: 'full-wall',
  obstacle: 'obstacle',
  npc: 'npc',
  player: 'player',
  label: 'label',
};

export function groupOfTool(tool: SceneToolId): SceneToolGroup {
  return SCENE_TOOL_GROUPS.find((group) => group.variants.some((variant) => variant.id === tool)) ?? SCENE_TOOL_GROUPS[0];
}

export function variantOfTool(tool: SceneToolId): SceneToolVariant {
  const group = groupOfTool(tool);
  return group.variants.find((variant) => variant.id === tool) ?? group.variants[0];
}

export function groupForDigit(digit: string): SceneToolGroup | undefined {
  return SCENE_TOOL_GROUPS.find((group) => group.digit === digit);
}

export function cycleVariant(tool: SceneToolId, step: 1 | -1): SceneToolId {
  const { variants } = groupOfTool(tool);
  const index = variants.findIndex((variant) => variant.id === tool);
  return variants[(index + step + variants.length) % variants.length].id;
}

export function playerToolForKind(kind: 'regular' | 'blocker', isSplasher: boolean): SceneToolId {
  if (kind === 'blocker') return 'blocker';
  return isSplasher ? 'splasher' : 'player';
}

/** The tool that paints the scene itself, or null for tools handled by their own click logic (selection, targets, paths). */
export function paintToolFor(tool: SceneToolId): EditorTool | null {
  switch (tool) {
    case 'full-wall':
    case 'low-wall':
      return 'wall';
    case 'door':
      return 'door';
    case 'obstacle':
      return 'obstacle';
    case 'pillar':
      return 'pillar';
    case 'npc':
      return 'npc-add';
    case 'npc-spawn':
      return 'npc-spawn';
    case 'player':
      return 'regular-player';
    case 'splasher':
      return 'splasher';
    case 'blocker':
      return 'blocker';
    default:
      return null;
  }
}

export const isBrushSceneTool = (tool: SceneToolId): boolean => tool === 'full-wall' || tool === 'low-wall' || tool === 'door';
