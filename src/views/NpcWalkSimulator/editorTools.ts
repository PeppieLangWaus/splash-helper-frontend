import type { WallEdge } from '../../simulator/grid';
import { SPLASH_ATTACK_INTERVAL_TICKS, SPLASH_ATTACK_RANGE } from '../../simulator/rules';
import type { AttackConfig, PlayerKind, SimulationSetup } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import type { PointerTarget } from './pointerTarget';

export type EditorTool =
  | 'wall'
  | 'obstacle'
  | 'npc'
  | 'regular-player'
  | 'splasher'
  | 'blocker'
  | 'target'
  | 'erase'
  | 'move-player';

export const EDITOR_TOOLS: ReadonlyArray<{ tool: EditorTool; label: string }> = [
  { tool: 'wall', label: 'Wall' },
  { tool: 'obstacle', label: 'Obstacle' },
  { tool: 'npc', label: 'NPC spawn' },
  { tool: 'regular-player', label: 'Player' },
  { tool: 'splasher', label: 'Splasher' },
  { tool: 'blocker', label: 'Blocker' },
  { tool: 'target', label: 'Target tile' },
  { tool: 'move-player', label: 'Move player' },
  { tool: 'erase', label: 'Erase' },
];

export function findPlayerIdAt(setup: SimulationSetup, tile: Tile): number | null {
  const index = setup.players.findIndex((player) => sameTile(player.tile, tile));
  return index === -1 ? null : index;
}

function hasObstacleAt(setup: SimulationSetup, tile: Tile): boolean {
  return setup.blockedTiles.some((obstacle) => sameTile(obstacle, tile));
}

function isNpcSpawn(setup: SimulationSetup, tile: Tile): boolean {
  return setup.npcs.some((npc) => sameTile(npc.spawn, tile));
}

function sameEdge(a: WallEdge, b: WallEdge): boolean {
  return a.x === b.x && a.y === b.y && a.side === b.side;
}

const SPLASH_ATTACK: AttackConfig = {
  npcIndex: 0,
  range: SPLASH_ATTACK_RANGE,
  intervalTicks: SPLASH_ATTACK_INTERVAL_TICKS,
};

function withPlayer(setup: SimulationSetup, tile: Tile, kind: PlayerKind, attack?: AttackConfig): SimulationSetup {
  const alreadyThere = setup.players.some(
    (player) =>
      sameTile(player.tile, tile) && (player.kind ?? 'regular') === kind && Boolean(player.attack) === Boolean(attack),
  );
  if (alreadyThere || hasObstacleAt(setup, tile)) return setup;
  return { ...setup, players: [...setup.players, { tile, kind, ...(attack ? { attack } : {}) }] };
}

export function withWalls(setup: SimulationSetup, edges: WallEdge[]): SimulationSetup {
  const walls = setup.walls ?? [];
  const fresh = edges.filter((edge) => !walls.some((wall) => sameEdge(wall, edge)));
  return fresh.length === 0 ? setup : { ...setup, walls: [...walls, ...fresh] };
}

function withErasedTile(setup: SimulationSetup, tile: Tile): SimulationSetup {
  const blockedTiles = setup.blockedTiles.filter((obstacle) => !sameTile(obstacle, tile));
  const players = setup.players.filter((player) => !sameTile(player.tile, tile));
  const unchanged = blockedTiles.length === setup.blockedTiles.length && players.length === setup.players.length;
  return unchanged ? setup : { ...setup, blockedTiles, players };
}

export function applyEditorTool(setup: SimulationSetup, tool: EditorTool, target: PointerTarget): SimulationSetup {
  const { tile } = target;
  switch (tool) {
    case 'wall':
      return withWalls(setup, [target.nearestEdge]);
    case 'obstacle': {
      const occupied = hasObstacleAt(setup, tile) || isNpcSpawn(setup, tile) || findPlayerIdAt(setup, tile) !== null;
      return occupied ? setup : { ...setup, blockedTiles: [...setup.blockedTiles, tile] };
    }
    case 'npc': {
      if (hasObstacleAt(setup, tile) || isNpcSpawn(setup, tile)) return setup;
      return { ...setup, npcs: setup.npcs.map((npc, index) => (index === 0 ? { ...npc, spawn: tile } : npc)) };
    }
    case 'regular-player':
      return withPlayer(setup, tile, 'regular');
    case 'splasher':
      return withPlayer(setup, tile, 'regular', SPLASH_ATTACK);
    case 'blocker':
      return withPlayer(setup, tile, 'blocker');
    case 'erase': {
      const walls = setup.walls ?? [];
      const edge = target.nearestEdge;
      if (target.isNearEdge && walls.some((wall) => sameEdge(wall, edge))) {
        return { ...setup, walls: walls.filter((wall) => !sameEdge(wall, edge)) };
      }
      return withErasedTile(setup, tile);
    }
    case 'move-player':
    case 'target':
      return setup;
  }
}
