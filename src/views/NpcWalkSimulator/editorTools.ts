import type { WallEdge } from '../../simulator/grid';
import { SPLASH_ATTACK_INTERVAL_TICKS, SPLASH_ATTACK_RANGE } from '../../simulator/rules';
import type { AttackConfig, PlayerKind, SimulationSetup } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import type { PointerTarget } from './pointerTarget';

export type EditorTool = 'wall' | 'obstacle' | 'npc' | 'regular-player' | 'splasher' | 'blocker' | 'erase' | 'move-player';

export const EDITOR_TOOLS: ReadonlyArray<{ tool: EditorTool; label: string }> = [
  { tool: 'wall', label: 'Wall' },
  { tool: 'obstacle', label: 'Obstacle' },
  { tool: 'npc', label: 'NPC spawn' },
  { tool: 'regular-player', label: 'Player' },
  { tool: 'splasher', label: 'Splasher' },
  { tool: 'blocker', label: 'Blocker' },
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

function withWall(setup: SimulationSetup, edge: WallEdge | null): SimulationSetup {
  const walls = setup.walls ?? [];
  if (edge === null || walls.some((wall) => sameEdge(wall, edge))) return setup;
  return { ...setup, walls: [...walls, edge] };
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
      return withWall(setup, target.nearestEdge);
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
      if (target.isNearEdge && edge && walls.some((wall) => sameEdge(wall, edge))) {
        return { ...setup, walls: walls.filter((wall) => !sameEdge(wall, edge)) };
      }
      return withErasedTile(setup, tile);
    }
    case 'move-player':
      return setup;
  }
}

export const MIN_GRID_SIZE = 10;
export const MAX_GRID_SIZE = 60;

export function clampGridSize(size: number): number {
  return Math.max(MIN_GRID_SIZE, Math.min(MAX_GRID_SIZE, Math.round(size)));
}

export function resizeSetup(setup: SimulationSetup, width: number, height: number): SimulationSetup {
  const isInside = (tile: Tile) => tile.x >= 0 && tile.y >= 0 && tile.x < width && tile.y < height;
  const clampToGrid = (tile: Tile): Tile => ({ x: Math.min(tile.x, width - 1), y: Math.min(tile.y, height - 1) });
  return {
    ...setup,
    width,
    height,
    blockedTiles: setup.blockedTiles.filter(isInside),
    walls: (setup.walls ?? []).filter((wall) => isInside(wall) && (wall.side === 'east' ? wall.x < width - 1 : wall.y < height - 1)),
    players: setup.players.filter((player) => isInside(player.tile)),
    npcs: setup.npcs.map((npc) => ({ ...npc, spawn: clampToGrid(npc.spawn) })),
  };
}
