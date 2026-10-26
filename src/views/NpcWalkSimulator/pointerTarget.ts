import type { DiagonalOrientation, WallEdge } from '../../simulator/grid';
import type { Tile } from '../../simulator/tile';
import { CELL_SIZE } from './drawSimulation';

const NEAR_EDGE_FRACTION = 0.28;

export interface PointerTarget {
  tile: Tile;
  nearestEdge: WallEdge;
  isNearEdge: boolean;
  nearestDiagonal: DiagonalOrientation;
}

type TileSide = 'west' | 'east' | 'south' | 'north';

function edgeOnSide(tile: Tile, side: TileSide): WallEdge {
  switch (side) {
    case 'west':
      return { x: tile.x - 1, y: tile.y, side: 'east' };
    case 'east':
      return { x: tile.x, y: tile.y, side: 'east' };
    case 'south':
      return { x: tile.x, y: tile.y - 1, side: 'north' };
    case 'north':
      return { x: tile.x, y: tile.y, side: 'north' };
  }
}

export function pointerTargetFromWorldPoint(x: number, y: number): PointerTarget {
  const column = Math.floor(x / CELL_SIZE);
  const row = Math.floor(y / CELL_SIZE);
  const tile = { x: column, y: -(row + 1) };

  const fromWest = (x - column * CELL_SIZE) / CELL_SIZE;
  const fromSouth = 1 - (y - row * CELL_SIZE) / CELL_SIZE;
  const sideDistances: Array<[TileSide, number]> = [
    ['west', fromWest],
    ['east', 1 - fromWest],
    ['south', fromSouth],
    ['north', 1 - fromSouth],
  ];
  const [nearestSide, nearestDistance] = sideDistances.reduce((best, candidate) => (candidate[1] < best[1] ? candidate : best));

  const nearestDiagonal: DiagonalOrientation =
    Math.abs(fromSouth - fromWest) <= Math.abs(fromSouth + fromWest - 1) ? 'slash' : 'backslash';

  return {
    tile,
    nearestEdge: edgeOnSide(tile, nearestSide),
    isNearEdge: nearestDistance < NEAR_EDGE_FRACTION,
    nearestDiagonal,
  };
}
