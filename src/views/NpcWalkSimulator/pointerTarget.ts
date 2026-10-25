import type { WallEdge } from '../../simulator/grid';
import type { SimulationSetup } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';
import { CELL_SIZE } from './drawSimulation';

const NEAR_EDGE_FRACTION = 0.28;

export interface PointerTarget {
  tile: Tile;
  nearestEdge: WallEdge | null;
  isNearEdge: boolean;
}

type TileSide = 'west' | 'east' | 'south' | 'north';

function edgeOnSide(setup: SimulationSetup, tile: Tile, side: TileSide): WallEdge | null {
  switch (side) {
    case 'west':
      return tile.x > 0 ? { x: tile.x - 1, y: tile.y, side: 'east' } : null;
    case 'east':
      return tile.x < setup.width - 1 ? { x: tile.x, y: tile.y, side: 'east' } : null;
    case 'south':
      return tile.y > 0 ? { x: tile.x, y: tile.y - 1, side: 'north' } : null;
    case 'north':
      return tile.y < setup.height - 1 ? { x: tile.x, y: tile.y, side: 'north' } : null;
  }
}

export function pointerTargetFromCanvasPoint(setup: SimulationSetup, x: number, y: number): PointerTarget | null {
  const column = Math.floor(x / CELL_SIZE);
  const row = Math.floor(y / CELL_SIZE);
  const tile = { x: column, y: setup.height - 1 - row };
  const inside = tile.x >= 0 && tile.y >= 0 && tile.x < setup.width && tile.y < setup.height;
  if (!inside) return null;

  const fromWest = (x - column * CELL_SIZE) / CELL_SIZE;
  const fromSouth = 1 - (y - row * CELL_SIZE) / CELL_SIZE;
  const sideDistances: Array<[TileSide, number]> = [
    ['west', fromWest],
    ['east', 1 - fromWest],
    ['south', fromSouth],
    ['north', 1 - fromSouth],
  ];
  const [nearestSide, nearestDistance] = sideDistances.reduce((best, candidate) => (candidate[1] < best[1] ? candidate : best));

  return {
    tile,
    nearestEdge: edgeOnSide(setup, tile, nearestSide),
    isNearEdge: nearestDistance < NEAR_EDGE_FRACTION,
  };
}
