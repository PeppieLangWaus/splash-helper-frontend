import { resolveNpcRanges } from '../../simulator/simulation';
import type { SimulationSetup } from '../../simulator/simulation';
import type { TileBounds } from '../../simulator/tile';

const FOCUS_MARGIN = 3;
const DEFAULT_FOCUS_HALF_SIZE = 10;

function include(bounds: TileBounds | null, minX: number, maxX: number, minY: number, maxY: number): TileBounds {
  if (!bounds) return { minX, maxX, minY, maxY };
  return {
    minX: Math.min(bounds.minX, minX),
    maxX: Math.max(bounds.maxX, maxX),
    minY: Math.min(bounds.minY, minY),
    maxY: Math.max(bounds.maxY, maxY),
  };
}

export function focusTileBounds(setup: SimulationSetup): TileBounds {
  let bounds: TileBounds | null = null;
  for (const npc of setup.npcs) {
    const reach = resolveNpcRanges(npc).aggressionRange + FOCUS_MARGIN;
    bounds = include(bounds, npc.spawn.x - reach, npc.spawn.x + reach, npc.spawn.y - reach, npc.spawn.y + reach);
    if (npc.start) bounds = include(bounds, npc.start.x, npc.start.x, npc.start.y, npc.start.y);
  }
  for (const player of setup.players) bounds = include(bounds, player.tile.x - 1, player.tile.x + 1, player.tile.y - 1, player.tile.y + 1);
  for (const tile of setup.blockedTiles) bounds = include(bounds, tile.x, tile.x, tile.y, tile.y);
  for (const tile of [...(setup.diagonalWalls ?? []), ...(setup.diagonalDoors ?? [])]) bounds = include(bounds, tile.x, tile.x, tile.y, tile.y);
  for (const wall of [...(setup.walls ?? []), ...(setup.doors ?? [])]) bounds = include(bounds, wall.x, wall.x + 1, wall.y, wall.y + 1);
  for (const pillar of setup.pillars ?? []) bounds = include(bounds, pillar.x, pillar.x, pillar.y, pillar.y);
  return bounds ?? { minX: -DEFAULT_FOCUS_HALF_SIZE, maxX: DEFAULT_FOCUS_HALF_SIZE, minY: -DEFAULT_FOCUS_HALF_SIZE, maxY: DEFAULT_FOCUS_HALF_SIZE };
}
