import { BINDING_SPELLS, SHOVE_ATTACK_TICKS } from './rules';
import type { BindingSpell } from './rules';
import type { DoorRef } from './grid';
import type { Tile } from './tile';

export type PlayerAction =
  | { tick: number; type: 'attack'; npcIndex: number }
  | { tick: number; type: 'shove'; npcIndex: number }
  | { tick: number; type: 'binding'; spell: BindingSpell; npcIndex: number }
  | { tick: number; type: 'door'; door: DoorRef; open: boolean }
  | { tick: number; type: 'diagonal-door'; tile: Tile; open: boolean }
  | { tick: number; type: 'walk'; to: Tile };

export type NpcAction = Extract<PlayerAction, { type: 'walk' }>;

export const MAX_ACTION_TICK = 100_000;
export const MAX_ACTIONS_PER_PLAYER = 100;
export const MAX_ACTIONS_PER_NPC = 100;

export interface SequenceContext {
  startsAttacking: boolean;
  npcSizes: readonly number[];
}

export const TOO_LARGE_TO_SHOVE = 'That creature is too large to knock back!';

export function sortByTick<Action extends PlayerAction>(actions: readonly Action[]): Action[] {
  return [...actions].sort((a, b) => a.tick - b.tick);
}

/**
 * An attack autocasts until the player walks, and a shove keeps the player busy for its attack speed, so neither can be
 * sequenced while the player is still doing another; walking is always allowed. A binding spell takes one tick to cast: its attack
 * speed only delays the next spell, which the simulation handles, so it never blocks other actions here.
 */
export function findSequenceError(actions: readonly PlayerAction[], { startsAttacking, npcSizes }: SequenceContext): string | null {
  if (actions.length > MAX_ACTIONS_PER_PLAYER) return `A player can have at most ${MAX_ACTIONS_PER_PLAYER} actions.`;

  let isAttacking = startsAttacking;
  let busyUntil = 0;
  let busyWith = '';
  let previousTick = 0;
  for (const action of sortByTick(actions)) {
    if (!Number.isInteger(action.tick) || action.tick < 1 || action.tick > MAX_ACTION_TICK) {
      return `Actions need a whole tick between 1 and ${MAX_ACTION_TICK}.`;
    }
    if (action.tick === previousTick) return `Only one action fits in tick ${action.tick}.`;
    previousTick = action.tick;

    if (action.type === 'walk') {
      isAttacking = false;
      continue;
    }
    if (action.type === 'door' || action.type === 'diagonal-door') {
      isAttacking = false;
      continue;
    }
    if (!Number.isInteger(action.npcIndex) || action.npcIndex < 0 || action.npcIndex >= npcSizes.length) {
      return `NPC ${action.npcIndex} does not exist.`;
    }
    const verb = describeVerb(action);
    if (isAttacking) return `Cannot ${verb} on tick ${action.tick}: already attacking. Walk first to cancel the autocast.`;
    if (action.tick < busyUntil) return `Cannot ${verb} on tick ${action.tick}: still ${busyWith} until tick ${busyUntil}.`;

    if (action.type === 'attack') {
      isAttacking = true;
    } else if (action.type === 'shove') {
      if (npcSizes[action.npcIndex] > 1) return TOO_LARGE_TO_SHOVE;
      busyUntil = action.tick + SHOVE_ATTACK_TICKS;
      busyWith = 'performing a shove';
    } else {
      if (!(action.spell in BINDING_SPELLS)) return `${action.spell} is not a binding spell.`;
    }
  }
  return null;
}

/** NPCs only walk, and a walk redirects one in progress, so the timeline just needs valid, distinct ticks. */
export function findNpcSequenceError(actions: readonly NpcAction[]): string | null {
  if (actions.length > MAX_ACTIONS_PER_NPC) return `An NPC can have at most ${MAX_ACTIONS_PER_NPC} actions.`;
  let previousTick = 0;
  for (const action of sortByTick(actions)) {
    if (!Number.isInteger(action.tick) || action.tick < 1 || action.tick > MAX_ACTION_TICK) {
      return `Actions need a whole tick between 1 and ${MAX_ACTION_TICK}.`;
    }
    if (action.tick === previousTick) return `Only one action fits in tick ${action.tick}.`;
    previousTick = action.tick;
  }
  return null;
}

function describeVerb(action: Extract<PlayerAction, { npcIndex: number }>): string {
  if (action.type === 'binding') return `cast ${BINDING_SPELLS[action.spell]?.label ?? action.spell}`;
  return action.type;
}

export function describeAction(action: PlayerAction): string {
  if (action.type === 'attack') return `Attack NPC ${action.npcIndex}`;
  if (action.type === 'shove') return `Shove NPC ${action.npcIndex}`;
  if (action.type === 'binding') return `Cast ${BINDING_SPELLS[action.spell].label} on NPC ${action.npcIndex}`;
  if (action.type === 'diagonal-door') return `${action.open ? 'Open' : 'Close'} the diagonal door at (${action.tile.x}, ${action.tile.y})`;
  if (action.type === 'door') return `${action.open ? 'Open' : 'Close'} the door at (${action.door.x}, ${action.door.y}) ${action.door.side}`;
  return `Walk to (${action.to.x}, ${action.to.y})`;
}
