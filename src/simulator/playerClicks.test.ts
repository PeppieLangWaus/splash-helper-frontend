import { describe, expect, it } from 'vitest';
import { clickOfAction, clicksOnTick } from './playerClicks';

describe('clickOfAction', () => {
  it('clicks the ground yellow when walking', () => {
    expect(clickOfAction({ tick: 3, type: 'walk', to: { x: 4, y: 5 } })).toEqual({ color: 'yellow', target: { kind: 'tile', tile: { x: 4, y: 5 } } });
  });

  it('clicks an NPC red for every way of acting on it', () => {
    const actions = [
      { tick: 1, type: 'attack', npcIndex: 2 },
      { tick: 1, type: 'shove', npcIndex: 2 },
      { tick: 1, type: 'binding', spell: 'bind', npcIndex: 2 },
    ] as const;
    for (const action of actions) {
      expect(clickOfAction(action)).toEqual({ color: 'red', target: { kind: 'npc', npcIndex: 2 } });
    }
  });

  it('clicks doors red', () => {
    expect(clickOfAction({ tick: 1, type: 'door', door: { x: 1, y: 2, side: 'north' }, open: true })).toEqual({
      color: 'red',
      target: { kind: 'door', door: { x: 1, y: 2, side: 'north' } },
    });
    expect(clickOfAction({ tick: 1, type: 'diagonal-door', tile: { x: 3, y: 3 }, open: false })).toEqual({
      color: 'red',
      target: { kind: 'diagonal-door', tile: { x: 3, y: 3 } },
    });
  });
});

describe('clicksOnTick', () => {
  const players = [
    { id: 7, actions: [{ tick: 2, type: 'walk', to: { x: 1, y: 1 } }, { tick: 5, type: 'attack', npcIndex: 0 }] as const },
    { id: 8, actions: [{ tick: 5, type: 'shove', npcIndex: 1 }] as const },
  ];

  it('collects only the clicks that happen on that tick, across players', () => {
    expect(clicksOnTick(players, 5)).toEqual([
      { playerId: 7, color: 'red', target: { kind: 'npc', npcIndex: 0 } },
      { playerId: 8, color: 'red', target: { kind: 'npc', npcIndex: 1 } },
    ]);
    expect(clicksOnTick(players, 2)).toHaveLength(1);
  });

  it('has no clicks on a quiet tick', () => {
    expect(clicksOnTick(players, 3)).toEqual([]);
  });
});
