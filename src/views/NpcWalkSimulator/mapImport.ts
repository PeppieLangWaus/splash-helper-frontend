import type { SimulationSetup } from '../../simulator/simulation';
import type { WallEdge } from '../../simulator/grid';
import { sameEdge, withDiagonalDoors, withDiagonalWalls, withDoors, withPillar, withWalls } from './editorTools';
import { countStructures } from './mapStructures';
import type { MapStructures, StructureCounts } from './mapStructures';

export interface MapImportOptions {
  lowWalls: boolean;
}

/** Adds what the map shows to the scene, leaving everything already placed as it is. */
export function withMapStructures(setup: SimulationSetup, structures: MapStructures, { lowWalls }: MapImportOptions): SimulationSetup {
  const isFree = (edge: WallEdge) => ![...(setup.walls ?? []), ...(setup.doors ?? [])].some((placed) => sameEdge(placed, edge));
  const withEdges = withDoors(withWalls(setup, structures.walls.filter(isFree), lowWalls), structures.doors.filter(isFree));
  const withDiagonals = withDiagonalDoors(withDiagonalWalls(withEdges, structures.diagonalWalls, lowWalls), structures.diagonalDoors);
  return structures.pillars.reduce((current, { x, y, corner }) => withPillar(current, { x, y }, corner), withDiagonals);
}

export function structureCountsIn(setup: SimulationSetup): StructureCounts {
  return countStructures({
    walls: setup.walls,
    doors: setup.doors,
    diagonalWalls: setup.diagonalWalls,
    diagonalDoors: setup.diagonalDoors,
    pillars: setup.pillars,
  });
}

export function addedStructureCounts(before: SimulationSetup, after: SimulationSetup): StructureCounts {
  const earlier = structureCountsIn(before);
  const later = structureCountsIn(after);
  return {
    walls: later.walls - earlier.walls,
    doors: later.doors - earlier.doors,
    diagonalWalls: later.diagonalWalls - earlier.diagonalWalls,
    diagonalDoors: later.diagonalDoors - earlier.diagonalDoors,
    pillars: later.pillars - earlier.pillars,
  };
}
