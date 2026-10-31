import type { DoorTarget } from '../../simulator/grid';
import { BINDING_SPELLS } from '../../simulator/rules';
import type { TickEvent } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';

function formatTile(tile: Tile): string {
  return `(${tile.x}, ${tile.y})`;
}

const SHOVE_FAILURES = {
  'too-large': 'it is too large to knock back',
  stunned: 'it is stunned or still immune',
  despawned: 'it is despawned',
};

const BINDING_FAILURES = {
  despawned: 'it is despawned',
  'already-frozen': 'it is already frozen',
  immune: 'it is immune after a stun',
};

const DOOR_FAILURES = {
  missing: 'there is no such door',
  'already-open': 'it is already open',
  'already-closed': 'it is already closed',
  unreachable: 'no tile beside it can be reached',
};

function describeDoor(target: DoorTarget): string {
  return target.kind === 'edge'
    ? `the door at ${formatTile(target.door)} (${target.door.side} edge)`
    : `the diagonal door at ${formatTile(target.tile)}`;
}

export function describeEvent(event: TickEvent): string {
  switch (event.type) {
    case 'wander-started':
      return `NPC ${event.npcIndex} starts walking to ${formatTile(event.destination)}`;
    case 'npc-moved':
      return `NPC ${event.npcIndex} moves ${formatTile(event.from)} → ${formatTile(event.to)}`;
    case 'npc-blocked':
      return `NPC ${event.npcIndex} blocked at ${formatTile(event.at)} wanting ${formatTile(event.wanted)} (despawns in ${event.ticksUntilDespawn} ticks)`;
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
    case 'player-attack-started':
      return `Player ${event.playerId} starts attacking NPC ${event.npcIndex}`;
    case 'player-moved':
      return `Player ${event.playerId} moves ${event.path.map(formatTile).join(' → ')}`;
    case 'player-walk-started':
      return `Player ${event.playerId} walks to ${formatTile(event.to)}${event.cancelledAttack ? ', cancelling its attack' : ''}`;
    case 'player-shoved':
      return `Player ${event.playerId} shoves NPC ${event.npcIndex}${event.to ? ` back to ${formatTile(event.to)}` : ' but it cannot be pushed'} and stuns it`;
    case 'player-door-toggled':
      return `Player ${event.playerId} ${event.open ? 'opens' : 'closes'} ${describeDoor(event.target)}`;
    case 'player-door-failed':
      return `Player ${event.playerId} cannot use ${describeDoor(event.target)}: ${DOOR_FAILURES[event.reason]}`;
    case 'player-bound':
      return `Player ${event.playerId} casts ${BINDING_SPELLS[event.spell].label} on NPC ${event.npcIndex}, freezing it for ${event.frozenTicks} ticks`;
    case 'player-binding-failed':
      return `Player ${event.playerId} cannot bind NPC ${event.npcIndex} with ${BINDING_SPELLS[event.spell].label}: ${BINDING_FAILURES[event.reason]}`;
    case 'player-shove-failed':
      return `Player ${event.playerId} cannot shove NPC ${event.npcIndex}: ${SHOVE_FAILURES[event.reason]}`;
    case 'npc-walk-started':
      return `NPC ${event.npcIndex} is told to walk to ${formatTile(event.to)}`;
    case 'npc-action-skipped':
      return `NPC ${event.npcIndex} ignores the walk to ${formatTile(event.to)}: ${event.reason === 'despawned' ? 'despawned' : 'in combat'}`;
    case 'pids-shuffled':
      return 'Player PIDs reshuffled';
  }
}
