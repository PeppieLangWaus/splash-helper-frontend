import { describe, expect, it } from 'vitest';
import { contextMenuActions } from './contextMenu';

const bare = { hasLabel: false, canWalk: false, hasRemovable: false, doorIsOpen: null };

describe('contextMenuActions', () => {
  it('offers only Set label on an empty unlabelled tile', () => {
    expect(contextMenuActions(bare)).toEqual(['set-label', 'copy-coordinates']);
  });

  it('offers Edit label and Remove label once there is a label', () => {
    expect(contextMenuActions({ ...bare, hasLabel: true })).toEqual(['edit-label', 'remove-label', 'copy-coordinates']);
  });

  it('adds Walk here only when a player or NPC is selected', () => {
    expect(contextMenuActions({ ...bare, canWalk: true })).toEqual(['set-label', 'walk-here', 'copy-coordinates']);
  });

  it('adds Remove when there is something to remove', () => {
    expect(contextMenuActions({ ...bare, hasRemovable: true })).toEqual(['set-label', 'remove', 'copy-coordinates']);
  });

  it('offers Close door for an open door and Open door for a closed one', () => {
    expect(contextMenuActions({ ...bare, doorIsOpen: true })).toEqual(['set-label', 'close-door', 'copy-coordinates']);
    expect(contextMenuActions({ ...bare, doorIsOpen: false })).toEqual(['set-label', 'open-door', 'copy-coordinates']);
  });

  it('lists everything in a fixed order', () => {
    expect(contextMenuActions({ hasLabel: true, canWalk: true, hasRemovable: true, doorIsOpen: false })).toEqual([
      'edit-label',
      'remove-label',
      'walk-here',
      'remove',
      'open-door',
      'copy-coordinates',
    ]);
  });
});
