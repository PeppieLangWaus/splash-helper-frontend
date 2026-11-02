import type { SimulationSetup } from '../../simulator/simulation';
import type { SceneToolId } from './sceneTools';
import type { Selectable } from './selection';

/** Tools like walls and obstacles have nothing to configure, so they get no Tool settings window. */
export function hasToolSettings(tool: SceneToolId, setup: SimulationSetup, selection: ReadonlyArray<Selectable>): boolean {
  switch (tool) {
    case 'select':
    case 'move':
      return selection.length > 0;
    case 'door':
    case 'label':
    case 'npc':
    case 'npc-spawn':
    case 'npc-target':
    case 'npc-path':
      return true;
    case 'player':
    case 'splasher':
    case 'blocker':
    case 'player-target':
    case 'player-path':
      return setup.players.length > 0;
    default:
      return false;
  }
}
