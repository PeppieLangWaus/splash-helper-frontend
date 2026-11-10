import type { DoorRef } from './grid';
import type { PlayerAction } from './actionSequence';
import type { Tile } from './tile';

/** Red clicks land on something you can interact with; yellow clicks land on the ground. */
export type ClickColor = 'red' | 'yellow';

export type ClickTarget =
  | { kind: 'tile'; tile: Tile }
  | { kind: 'npc'; npcIndex: number }
  | { kind: 'door'; door: DoorRef }
  | { kind: 'diagonal-door'; tile: Tile };

export interface PlayerClick {
  playerId: number;
  color: ClickColor;
  target: ClickTarget;
}

export function clickOfAction(action: PlayerAction): Pick<PlayerClick, 'color' | 'target'> {
  switch (action.type) {
    case 'walk':
      return { color: 'yellow', target: { kind: 'tile', tile: action.to } };
    case 'door':
      return { color: 'red', target: { kind: 'door', door: action.door } };
    case 'diagonal-door':
      return { color: 'red', target: { kind: 'diagonal-door', tile: action.tile } };
    default:
      return { color: 'red', target: { kind: 'npc', npcIndex: action.npcIndex } };
  }
}

/** The clicks the players make on `tick`, one per sequenced action that starts then. */
export function clicksOnTick(players: ReadonlyArray<{ id: number; actions: readonly PlayerAction[] }>, tick: number): PlayerClick[] {
  return players.flatMap((player) => player.actions.filter((action) => action.tick === tick).map((action) => ({ playerId: player.id, ...clickOfAction(action) })));
}
