export type ContextMenuAction = 'set-label' | 'edit-label' | 'remove-label' | 'walk-here' | 'remove' | 'open-door' | 'close-door' | 'copy-coordinates';

export interface ContextMenuFacts {
  hasLabel: boolean;
  canWalk: boolean;
  hasRemovable: boolean;
  doorIsOpen: boolean | null;
}

export const CONTEXT_MENU_ACTION_LABELS: Record<ContextMenuAction, string> = {
  'set-label': 'Set label',
  'edit-label': 'Edit label',
  'remove-label': 'Remove label',
  'walk-here': 'Walk here',
  remove: 'Remove',
  'open-door': 'Open door',
  'close-door': 'Close door',
  'copy-coordinates': 'Copy coordinates',
};

export function contextMenuActions({ hasLabel, canWalk, hasRemovable, doorIsOpen }: ContextMenuFacts): ContextMenuAction[] {
  const actions: ContextMenuAction[] = hasLabel ? ['edit-label', 'remove-label'] : ['set-label'];
  if (canWalk) actions.push('walk-here');
  if (hasRemovable) actions.push('remove');
  if (doorIsOpen !== null) actions.push(doorIsOpen ? 'close-door' : 'open-door');
  actions.push('copy-coordinates');
  return actions;
}
