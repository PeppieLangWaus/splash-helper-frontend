import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import { addedStructureCounts, withMapStructures } from './mapImport';
import type { MapStructures } from './mapStructures';

const EMPTY_SETUP: SimulationSetup = { blockedTiles: [], npcs: [], players: [] };
const NO_STRUCTURES: MapStructures = { walls: [], doors: [], diagonalWalls: [], diagonalDoors: [], pillars: [] };

describe('withMapStructures', () => {
  it('adds every kind of piece the map shows', () => {
    const structures: MapStructures = {
      walls: [{ x: 1, y: 1, side: 'north' }],
      doors: [{ x: 2, y: 1, side: 'east' }],
      diagonalWalls: [{ x: 3, y: 3, orientation: 'slash' }],
      diagonalDoors: [{ x: 4, y: 4, orientation: 'backslash', open: false }],
      pillars: [{ x: 5, y: 5, corner: 'ne' }],
    };
    const setup = withMapStructures(EMPTY_SETUP, structures, { lowWalls: false });
    expect(setup.walls).toEqual([{ x: 1, y: 1, side: 'north' }]);
    expect(setup.doors).toEqual([{ x: 2, y: 1, side: 'east', open: false }]);
    expect(setup.diagonalWalls).toEqual([{ x: 3, y: 3, orientation: 'slash' }]);
    expect(setup.diagonalDoors).toEqual([{ x: 4, y: 4, orientation: 'backslash', open: false }]);
    expect(setup.pillars).toEqual([{ x: 5, y: 5, corner: 'ne' }]);
  });

  it('keeps which tile a wall or door stands in', () => {
    const structures: MapStructures = {
      ...NO_STRUCTURES,
      walls: [{ x: 1, y: 1, side: 'north', farSide: true }],
      doors: [{ x: 2, y: 1, side: 'east', farSide: true }],
    };
    const setup = withMapStructures(EMPTY_SETUP, structures, { lowWalls: false });
    expect(setup.walls).toEqual([{ x: 1, y: 1, side: 'north', farSide: true }]);
    expect(setup.doors).toEqual([{ x: 2, y: 1, side: 'east', open: false, farSide: true }]);
  });

  it('can add the walls as low barriers', () => {
    const structures = { ...NO_STRUCTURES, walls: [{ x: 0, y: 0, side: 'east' as const }], diagonalWalls: [{ x: 1, y: 1, orientation: 'slash' as const }] };
    const setup = withMapStructures(EMPTY_SETUP, structures, { lowWalls: true });
    expect(setup.walls).toEqual([{ x: 0, y: 0, side: 'east', low: true }]);
    expect(setup.diagonalWalls).toEqual([{ x: 1, y: 1, orientation: 'slash', low: true }]);
  });

  it('keeps what was placed by hand', () => {
    const placed: SimulationSetup = {
      ...EMPTY_SETUP,
      blockedTiles: [{ x: 3, y: 3 }],
      walls: [{ x: 1, y: 1, side: 'north' }],
      pillars: [{ x: 5, y: 5, corner: 'ne' }],
    };
    const structures: MapStructures = {
      ...NO_STRUCTURES,
      doors: [{ x: 1, y: 1, side: 'north' }],
      diagonalWalls: [{ x: 3, y: 3, orientation: 'slash' }],
      pillars: [{ x: 5, y: 5, corner: 'ne' }],
    };
    const setup = withMapStructures(placed, structures, { lowWalls: false });
    expect(setup.doors ?? []).toEqual([]);
    expect(setup.diagonalWalls ?? []).toEqual([]);
    expect(setup.pillars).toHaveLength(1);
    expect(setup.blockedTiles).toEqual([{ x: 3, y: 3 }]);
  });

  it('does not move a wall or door already on an edge to the map\'s side of it', () => {
    const placed: SimulationSetup = { ...EMPTY_SETUP, walls: [{ x: 1, y: 1, side: 'north' }], doors: [{ x: 2, y: 1, side: 'east', open: true }] };
    const structures: MapStructures = {
      ...NO_STRUCTURES,
      walls: [{ x: 1, y: 1, side: 'north', farSide: true }],
      doors: [{ x: 2, y: 1, side: 'east', farSide: true }],
    };
    expect(withMapStructures(placed, structures, { lowWalls: false })).toBe(placed);
  });

  it('adds nothing a second time', () => {
    const structures: MapStructures = { ...NO_STRUCTURES, walls: [{ x: 1, y: 1, side: 'north' }], pillars: [{ x: 2, y: 2, corner: 'sw' }] };
    const once = withMapStructures(EMPTY_SETUP, structures, { lowWalls: false });
    expect(withMapStructures(once, structures, { lowWalls: false })).toBe(once);
  });
});

describe('addedStructureCounts', () => {
  it('counts only what the import added', () => {
    const before = withMapStructures(EMPTY_SETUP, { ...NO_STRUCTURES, walls: [{ x: 0, y: 0, side: 'north' }] }, { lowWalls: false });
    const after = withMapStructures(before, { ...NO_STRUCTURES, walls: [{ x: 0, y: 0, side: 'north' }, { x: 1, y: 0, side: 'north' }], pillars: [{ x: 4, y: 4, corner: 'nw' }] }, { lowWalls: false });
    expect(addedStructureCounts(before, after)).toEqual({ walls: 1, doors: 0, diagonalWalls: 0, diagonalDoors: 0, pillars: 1 });
  });
});
