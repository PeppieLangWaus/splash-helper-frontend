import type { PlayerAction } from '../../simulator/actionSequence';
import type { DoorTarget } from '../../simulator/grid';
import { BINDING_SPELLS } from '../../simulator/rules';
import type { BindingSpell } from '../../simulator/rules';
import type { SimulationSetup } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';

export interface SequencerActor {
  kind: 'player' | 'npc';
  index: number;
}

export type SequencerOrder =
  | { kind: 'walk' }
  | { kind: 'attack' }
  | { kind: 'shove' }
  | { kind: 'binding'; spell: BindingSpell }
  | { kind: 'door' };

export interface PendingSequencerOrder {
  actor: SequencerActor;
  order: SequencerOrder;
}

export interface SequencerMenuItem {
  label: string;
  order?: SequencerOrder;
  children?: SequencerMenuItem[];
}

export interface PickedThing {
  tile: Tile;
  npcIndex: number | null;
  door: { target: DoorTarget; isOpen: boolean } | null;
}

const MOVE_TO_TILE: SequencerMenuItem = { label: 'Move to tile', order: { kind: 'walk' } };

function bindingItems(wearsSwampbark: boolean): SequencerMenuItem[] {
  return (Object.entries(BINDING_SPELLS) as Array<[BindingSpell, (typeof BINDING_SPELLS)[BindingSpell]]>).map(([spell, rules]) => ({
    label: `${rules.label} (${wearsSwampbark ? rules.swampbarkFreezeTicks : rules.freezeTicks}t)`,
    order: { kind: 'binding', spell },
  }));
}

export function sequencerMenuItems(actor: SequencerActor, setup: SimulationSetup): SequencerMenuItem[] {
  if (actor.kind === 'npc') return setup.npcs[actor.index] ? [MOVE_TO_TILE] : [];
  const player = setup.players[actor.index];
  if (!player || player.kind === 'blocker') return [];
  return [
    MOVE_TO_TILE,
    { label: 'Attack', order: { kind: 'attack' } },
    { label: 'Shove', order: { kind: 'shove' } },
    { label: 'Open/Close door', order: { kind: 'door' } },
    { label: 'Binding', children: bindingItems(Boolean(player.swampbark)) },
  ];
}

export function actorLabel({ kind, index }: SequencerActor): string {
  return `${kind === 'npc' ? 'NPC' : 'Player'} ${index}`;
}

export function sequencerPrompt({ actor, order }: PendingSequencerOrder): string {
  const who = actorLabel(actor);
  switch (order.kind) {
    case 'walk':
      return `Click the tile ${who} should move to`;
    case 'attack':
      return `Click the NPC ${who} should attack`;
    case 'shove':
      return `Click the NPC ${who} should shove`;
    case 'binding':
      return `Click the NPC ${who} should cast ${BINDING_SPELLS[order.spell].label} on`;
    case 'door':
      return `Click the door ${who} should open or close`;
  }
}

export type PickKind = 'tile' | 'npc' | 'door';

export function pickKindOf(order: SequencerOrder): PickKind {
  if (order.kind === 'walk') return 'tile';
  return order.kind === 'door' ? 'door' : 'npc';
}

export function wrongPickMessage(order: SequencerOrder): string {
  const kind = pickKindOf(order);
  if (kind === 'npc') return 'That is not an NPC. Click an NPC, or press Esc to cancel.';
  return 'There is no door there. Click a door, or press Esc to cancel.';
}

/** The action to queue for what was clicked, or null when the click is not what the order is waiting for. */
export function actionForPick(order: SequencerOrder, tick: number, picked: PickedThing): PlayerAction | null {
  if (order.kind === 'walk') return { tick, type: 'walk', to: picked.tile };
  if (order.kind === 'door') {
    if (!picked.door) return null;
    const open = !picked.door.isOpen;
    const { target } = picked.door;
    return target.kind === 'edge' ? { tick, type: 'door', door: target.door, open } : { tick, type: 'diagonal-door', tile: target.tile, open };
  }
  if (picked.npcIndex === null) return null;
  if (order.kind === 'binding') return { tick, type: 'binding', spell: order.spell, npcIndex: picked.npcIndex };
  return { tick, type: order.kind, npcIndex: picked.npcIndex };
}
