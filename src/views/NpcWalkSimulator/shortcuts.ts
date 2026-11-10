import { SCENE_TOOL_GROUPS } from './sceneTools';

export interface ShortcutEntry {
  keys: string;
  action: string;
}

export interface ShortcutSection {
  title: string;
  entries: ReadonlyArray<ShortcutEntry>;
}

export const SHORTCUT_SECTIONS: ReadonlyArray<ShortcutSection> = [
  {
    title: 'Scene tools',
    entries: [
      ...SCENE_TOOL_GROUPS.map((group) => ({
        keys: `Ctrl + ${group.digit}`,
        action: `${group.label}${group.variants.length > 1 ? `: ${group.variants.map((variant) => variant.label).join(', ')}` : ''}`,
      })),
      { keys: 'Tab', action: 'Next option of the current tool' },
      { keys: 'Shift + Tab', action: 'Previous option of the current tool' },
      { keys: 'R', action: 'Rotate: the door being placed, or the selected doors' },
      { keys: 'Ctrl + click', action: 'Select or deselect what is under the pointer' },
      { keys: 'Shift + click', action: 'Player tools: add a player on top of an existing one. Label tool: label the tile under an NPC' },
      { keys: 'Click NPC, then player', action: 'NPC Target: make that NPC continually chase the player' },
      { keys: 'Ctrl + Shift + click', action: 'Remove what is under the pointer (not the whole selection)' },
      { keys: 'Right click', action: 'Menu: set or edit a label, walk the selection here, remove, open or close a door' },
      { keys: 'Delete', action: 'Delete the selection' },
      { keys: 'Ctrl + Z', action: 'Undo the last scene edit' },
      { keys: 'Ctrl + Y', action: 'Redo (Ctrl + Shift + Z also works)' },
      { keys: 'Esc', action: 'Clear the selection' },
    ],
  },
  {
    title: 'Time controls',
    entries: [
      { keys: 'Right arrow', action: 'Next tick' },
      { keys: 'Left arrow', action: 'Previous tick' },
      { keys: 'Ctrl + Right arrow', action: 'Next guide step' },
      { keys: 'Ctrl + Left arrow', action: 'Previous guide step' },
      { keys: 'Space', action: 'Play, pause or resume' },
      { keys: 'Ctrl + Space', action: 'Reset to tick 0' },
    ],
  },
  {
    title: 'View',
    entries: [
      { keys: 'Scroll', action: 'Zoom' },
      { keys: 'Right or middle drag', action: 'Pan' },
      { keys: '?', action: 'Show or hide this list' },
    ],
  },
];
