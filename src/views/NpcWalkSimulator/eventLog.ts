import type { TickEvent } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';

function formatTile(tile: Tile): string {
  return `(${tile.x}, ${tile.y})`;
}

export function describeEvent(event: TickEvent): string {
  switch (event.type) {
    case 'wander-started':
      return `NPC ${event.npcIndex} starts walking to ${formatTile(event.destination)}`;
    case 'npc-moved':
      return `NPC ${event.npcIndex} moves ${formatTile(event.from)} → ${formatTile(event.to)}`;
    case 'npc-blocked':
      return `NPC ${event.npcIndex} blocked at ${formatTile(event.at)} wanting ${formatTile(event.wanted)} (${event.blockedTicks} ticks)`;
    case 'npc-arrived':
      return `NPC ${event.npcIndex} arrived at ${formatTile(event.at)}`;
    case 'npc-path-abandoned':
      return `NPC ${event.npcIndex} gave up its path at ${formatTile(event.at)}`;
    case 'npc-despawned':
      return `NPC ${event.npcIndex} despawned at ${formatTile(event.at)}`;
    case 'npc-respawned':
      return `NPC ${event.npcIndex} respawned at ${formatTile(event.at)}`;
    case 'npc-attacked':
      return `Player ${event.playerId} attacks NPC ${event.npcIndex} from ${event.fromOutsideAggression ? 'outside' : 'inside'} its aggression range`;
    case 'npc-combat-mode':
      return event.mode === 'none' ? `NPC ${event.npcIndex} leaves combat` : `NPC ${event.npcIndex} is ${event.mode}`;
    case 'pids-shuffled':
      return 'Player PIDs reshuffled';
  }
}
