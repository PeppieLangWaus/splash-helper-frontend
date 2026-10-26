import { describe, expect, it } from 'vitest';
import { findSequenceError } from './actionSequence';
import type { PlayerAction } from './actionSequence';

const attack = (tick: number, npcIndex = 0): PlayerAction => ({ tick, type: 'attack', npcIndex });
const shove = (tick: number, npcIndex = 0): PlayerAction => ({ tick, type: 'shove', npcIndex });
const bind = (tick: number, spell: 'bind' | 'snare' | 'entangle' = 'bind', npcIndex = 0): PlayerAction => ({ tick, type: 'binding', spell, npcIndex });
const door = (tick: number, open = true): PlayerAction => ({ tick, type: 'door', door: { x: 1, y: 2, side: 'north' }, open });
const walk = (tick: number, x = 5, y = 5): PlayerAction => ({ tick, type: 'walk', to: { x, y } });
const idle = { startsAttacking: false, npcSizes: [1, 1] };

describe('findSequenceError', () => {
  it('accepts an empty sequence', () => {
    expect(findSequenceError([], idle)).toBeNull();
  });

  it('rejects an attack while another attack is still going', () => {
    expect(findSequenceError([attack(1), attack(8)], idle)).toMatch(/already attacking/);
  });

  it('rejects an attack for a player that starts out attacking', () => {
    expect(findSequenceError([attack(3)], { ...idle, startsAttacking: true })).toMatch(/already attacking/);
  });

  it('allows walking after an attack, and attacking again after that', () => {
    expect(findSequenceError([attack(1), walk(6), attack(9)], idle)).toBeNull();
  });

  it('lets a walk cancel the attack a player starts out with', () => {
    expect(findSequenceError([walk(2), attack(4)], { ...idle, startsAttacking: true })).toBeNull();
  });

  it('allows walking while walking', () => {
    expect(findSequenceError([walk(1), walk(2, 9, 9)], idle)).toBeNull();
  });

  it('checks actions in tick order whatever order they are given in', () => {
    expect(findSequenceError([attack(9), walk(5), attack(1)], idle)).toBeNull();
    expect(findSequenceError([attack(9), attack(1)], idle)).toMatch(/tick 9/);
  });

  it('allows only one action per tick', () => {
    expect(findSequenceError([walk(4), attack(4)], idle)).toMatch(/Only one action/);
  });

  it('rejects ticks that are not whole numbers from 1', () => {
    expect(findSequenceError([walk(0)], idle)).not.toBeNull();
    expect(findSequenceError([walk(1.5)], idle)).not.toBeNull();
  });

  it('rejects an attack on an NPC that does not exist', () => {
    expect(findSequenceError([attack(1, 2)], idle)).toMatch(/NPC 2 does not exist/);
  });

  it('allows a shove from an idle player', () => {
    expect(findSequenceError([shove(2)], idle)).toBeNull();
  });

  it('rejects a shove while autocasting, until a walk cancels it', () => {
    expect(findSequenceError([attack(1), shove(4)], idle)).toMatch(/already attacking/);
    expect(findSequenceError([attack(1), walk(3), shove(4)], idle)).toBeNull();
  });

  it('keeps the player busy for five ticks after a shove, even if it walks', () => {
    expect(findSequenceError([shove(2), attack(6)], idle)).toMatch(/still performing a shove until tick 7/);
    expect(findSequenceError([shove(2), walk(3), shove(5)], idle)).toMatch(/still performing a shove/);
    expect(findSequenceError([shove(2), walk(3), attack(7)], idle)).toBeNull();
    expect(findSequenceError([shove(2), shove(7)], idle)).toBeNull();
  });

  it('rejects a shove on an NPC bigger than one tile', () => {
    expect(findSequenceError([shove(1, 1)], { ...idle, npcSizes: [1, 2] })).toMatch(/too large to knock back/);
    expect(findSequenceError([attack(1, 1)], { ...idle, npcSizes: [1, 2] })).toBeNull();
  });

  it('treats a binding spell like an attack while autocasting, but only casts for one tick', () => {
    expect(findSequenceError([bind(2)], idle)).toBeNull();
    expect(findSequenceError([attack(1), bind(4, 'snare')], idle)).toMatch(/already attacking/);
    expect(findSequenceError([bind(2), attack(3)], idle)).toBeNull();
    expect(findSequenceError([bind(2), walk(3), bind(4, 'entangle')], idle)).toBeNull();
    expect(findSequenceError([bind(2), shove(3)], idle)).toBeNull();
    expect(findSequenceError([shove(2), bind(4)], idle)).toMatch(/still performing a shove/);
  });

  it('lets a binding spell target a large NPC', () => {
    expect(findSequenceError([bind(1, 'bind', 1)], { ...idle, npcSizes: [1, 4] })).toBeNull();
  });

  it('treats a door click like a walk: it cancels the autocast but is never refused', () => {
    expect(findSequenceError([attack(1), door(3), attack(5)], idle)).toBeNull();
    expect(findSequenceError([door(2), door(3, false), door(4)], idle)).toBeNull();
    expect(findSequenceError([door(2), walk(2)], idle)).toMatch(/Only one action/);
  });
});
