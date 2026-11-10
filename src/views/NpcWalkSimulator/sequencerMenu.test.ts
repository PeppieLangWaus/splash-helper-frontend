import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { actionForPick, pickKindOf, sequencerMenuItems, sequencerPrompt } from './sequencerMenu';
import type { PickedThing } from './sequencerMenu';

const setup: SimulationSetup = {
  blockedTiles: [],
  walls: [],
  npcs: [{ spawn: { x: 0, y: 0 } }],
  players: [{ tile: { x: 3, y: 3 } }, { tile: { x: 5, y: 5 }, swampbark: true }, { tile: { x: 9, y: 9 }, kind: 'blocker' }],
};

const nothingPicked: PickedThing = { tile: { x: 2, y: 4 }, npcIndex: null, door: null };

describe('sequencerMenuItems', () => {
  it('offers a player movement, combat, binding and door orders', () => {
    const items = sequencerMenuItems({ kind: 'player', index: 0 }, setup);
    expect(items.map((item) => item.label)).toEqual(['Move to tile', 'Attack', 'Shove', 'Open/Close door', 'Binding']);
  });

  it('shows the plain freeze times in the binding submenu', () => {
    const binding = sequencerMenuItems({ kind: 'player', index: 0 }, setup).find((item) => item.label === 'Binding');
    expect(binding?.children?.map((item) => item.label)).toEqual(['Bind (8t)', 'Snare (16t)', 'Entangle (24t)']);
  });

  it('shows the swampbark freeze times when the player wears swampbark', () => {
    const binding = sequencerMenuItems({ kind: 'player', index: 1 }, setup).find((item) => item.label === 'Binding');
    expect(binding?.children?.map((item) => item.label)).toEqual(['Bind (14t)', 'Snare (22t)', 'Entangle (30t)']);
  });

  it('offers an NPC only Move to tile', () => {
    expect(sequencerMenuItems({ kind: 'npc', index: 0 }, setup)).toEqual([{ label: 'Move to tile', order: { kind: 'walk' } }]);
  });

  it('offers blockers and missing actors nothing', () => {
    expect(sequencerMenuItems({ kind: 'player', index: 2 }, setup)).toEqual([]);
    expect(sequencerMenuItems({ kind: 'player', index: 7 }, setup)).toEqual([]);
    expect(sequencerMenuItems({ kind: 'npc', index: 3 }, setup)).toEqual([]);
  });
});

describe('actionForPick', () => {
  it('queues a walk to the clicked tile on the given tick', () => {
    expect(actionForPick({ kind: 'walk' }, 21, nothingPicked)).toEqual({ tick: 21, type: 'walk', to: { x: 2, y: 4 } });
  });

  it('queues attacks and shoves on the clicked NPC', () => {
    const onNpc = { ...nothingPicked, npcIndex: 1 };
    expect(actionForPick({ kind: 'attack' }, 4, onNpc)).toEqual({ tick: 4, type: 'attack', npcIndex: 1 });
    expect(actionForPick({ kind: 'shove' }, 4, onNpc)).toEqual({ tick: 4, type: 'shove', npcIndex: 1 });
  });

  it('queues a binding spell on the clicked NPC', () => {
    expect(actionForPick({ kind: 'binding', spell: 'snare' }, 8, { ...nothingPicked, npcIndex: 0 })).toEqual({
      tick: 8,
      type: 'binding',
      spell: 'snare',
      npcIndex: 0,
    });
  });

  it('ignores a click that is not on an NPC', () => {
    expect(actionForPick({ kind: 'attack' }, 4, nothingPicked)).toBeNull();
    expect(actionForPick({ kind: 'binding', spell: 'bind' }, 4, nothingPicked)).toBeNull();
  });

  it('opens a closed edge door and closes an open one', () => {
    const door = { x: 1, y: 2, side: 'east' as const };
    const target = { kind: 'edge' as const, door };
    expect(actionForPick({ kind: 'door' }, 6, { ...nothingPicked, door: { target, isOpen: false } })).toEqual({ tick: 6, type: 'door', door, open: true });
    expect(actionForPick({ kind: 'door' }, 6, { ...nothingPicked, door: { target, isOpen: true } })).toEqual({ tick: 6, type: 'door', door, open: false });
  });

  it('queues diagonal doors by tile', () => {
    const target = { kind: 'diagonal' as const, tile: { x: 3, y: 3 } };
    expect(actionForPick({ kind: 'door' }, 6, { ...nothingPicked, door: { target, isOpen: false } })).toEqual({
      tick: 6,
      type: 'diagonal-door',
      tile: { x: 3, y: 3 },
      open: true,
    });
  });

  it('ignores a click that is not on a door', () => {
    expect(actionForPick({ kind: 'door' }, 6, nothingPicked)).toBeNull();
  });
});

describe('pickKindOf and sequencerPrompt', () => {
  it('asks for a tile, an NPC or a door depending on the order', () => {
    expect(pickKindOf({ kind: 'walk' })).toBe('tile');
    expect(pickKindOf({ kind: 'shove' })).toBe('npc');
    expect(pickKindOf({ kind: 'binding', spell: 'bind' })).toBe('npc');
    expect(pickKindOf({ kind: 'door' })).toBe('door');
  });

  it('names the actor and what to click', () => {
    expect(sequencerPrompt({ actor: { kind: 'player', index: 2 }, order: { kind: 'walk' } })).toBe('Click the tile Player 2 should move to');
    expect(sequencerPrompt({ actor: { kind: 'player', index: 0 }, order: { kind: 'binding', spell: 'entangle' } })).toBe(
      'Click the NPC Player 0 should cast Entangle on',
    );
  });
});
