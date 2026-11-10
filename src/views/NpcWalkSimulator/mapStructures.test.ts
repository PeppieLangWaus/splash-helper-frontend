import { describe, expect, it } from 'vitest';
import { DOOR_PIXEL, NO_PIXEL, PIXELS_PER_TILE, WALL_PIXEL, createMapPixelGrid, countStructures, describeStructureCounts, detectMapStructures, pixelIndex } from './mapStructures';
import type { MapPixel, MapPixelGrid } from './mapStructures';

const PIXEL_OF_CHARACTER: Record<string, MapPixel> = { '.': NO_PIXEL, '#': WALL_PIXEL, R: DOOR_PIXEL };

/** Draws a grid from rows of characters, one per map pixel with the north row first; tile (0, 0) is the bottom left. */
function gridFromRows(rows: string[]): MapPixelGrid {
  const tilesWide = rows[0].length / PIXELS_PER_TILE;
  const tilesHigh = rows.length / PIXELS_PER_TILE;
  const grid = createMapPixelGrid({ minX: 0, maxX: tilesWide - 1, minY: 0, maxY: tilesHigh - 1 });
  rows.forEach((row, rowIndex) => {
    [...row].forEach((character, column) => {
      const tile = { x: Math.floor(column / PIXELS_PER_TILE), y: tilesHigh - 1 - Math.floor(rowIndex / PIXELS_PER_TILE) };
      const subY = PIXELS_PER_TILE - 1 - (rowIndex % PIXELS_PER_TILE);
      grid.pixels[pixelIndex(grid, tile, column % PIXELS_PER_TILE, subY)] = PIXEL_OF_CHARACTER[character];
    });
  });
  return grid;
}

describe('detectMapStructures walls', () => {
  it('reads a line along the north row as a wall on the tile\'s north edge', () => {
    const found = detectMapStructures(gridFromRows(['####', '....', '....', '....']));
    expect(found.walls).toEqual([{ x: 0, y: 0, side: 'north' }]);
    expect(found.pillars).toEqual([]);
  });

  it('reads a line along the south row as the north edge of the tile below', () => {
    const found = detectMapStructures(gridFromRows(['....', '....', '....', '....', '....', '....', '....', '####']));
    expect(found.walls).toEqual([{ x: 0, y: -1, side: 'north', farSide: true }]);
  });

  it('reads east and west lines as edges between tiles', () => {
    const east = detectMapStructures(gridFromRows(['...#', '...#', '...#', '...#']));
    expect(east.walls).toEqual([{ x: 0, y: 0, side: 'east' }]);
    const west = detectMapStructures(gridFromRows(['#...', '#...', '#...', '#...']));
    expect(west.walls).toEqual([{ x: -1, y: 0, side: 'east', farSide: true }]);
  });

  it('keeps one wall when both tiles beside an edge draw it, standing in the tile stored with it', () => {
    const found = detectMapStructures(gridFromRows(['...##...', '...##...', '...##...', '...##...']));
    expect(found.walls).toEqual([{ x: 0, y: 0, side: 'east' }]);
  });

  it('needs every pixel of an edge', () => {
    const found = detectMapStructures(gridFromRows(['###.', '....', '....', '....']));
    expect(found.walls).toEqual([]);
  });

  it('ignores a tile the map paints solid', () => {
    const found = detectMapStructures(gridFromRows(['####', '####', '####', '####']));
    expect(found).toEqual({ walls: [], doors: [], diagonalWalls: [], diagonalDoors: [], pillars: [] });
  });
});

describe('detectMapStructures doors', () => {
  it('reads a red line as a door', () => {
    const found = detectMapStructures(gridFromRows(['RRRR', '....', '....', '....']));
    expect(found.doors).toEqual([{ x: 0, y: 0, side: 'north' }]);
    expect(found.walls).toEqual([]);
  });

  it('lets a door win over a wall drawn on the same edge', () => {
    const found = detectMapStructures(gridFromRows(['....', '....', '....', 'RRRR', '####', '....', '....', '....']));
    expect(found.doors).toEqual([{ x: 0, y: 0, side: 'north', farSide: true }]);
    expect(found.walls).toEqual([]);
  });
});

describe('detectMapStructures diagonals', () => {
  it('reads a rising diagonal as a slash wall', () => {
    const found = detectMapStructures(gridFromRows(['...#', '..#.', '.#..', '#...']));
    expect(found.diagonalWalls).toEqual([{ x: 0, y: 0, orientation: 'slash' }]);
    expect(found.pillars).toEqual([]);
  });

  it('reads a falling diagonal as a backslash wall', () => {
    const found = detectMapStructures(gridFromRows(['#...', '.#..', '..#.', '...#']));
    expect(found.diagonalWalls).toEqual([{ x: 0, y: 0, orientation: 'backslash' }]);
  });

  it('reads a red diagonal as a closed diagonal door', () => {
    const found = detectMapStructures(gridFromRows(['...R', '..R.', '.R..', 'R...']));
    expect(found.diagonalDoors).toEqual([{ x: 0, y: 0, orientation: 'slash', open: false }]);
    expect(found.diagonalWalls).toEqual([]);
  });
});

describe('detectMapStructures pillars', () => {
  it('reads a lone lit corner pixel as a pillar on that corner', () => {
    expect(detectMapStructures(gridFromRows(['...#', '....', '....', '....'])).pillars).toEqual([{ x: 0, y: 0, corner: 'ne' }]);
    expect(detectMapStructures(gridFromRows(['#...', '....', '....', '....'])).pillars).toEqual([{ x: 0, y: 0, corner: 'nw' }]);
    expect(detectMapStructures(gridFromRows(['....', '....', '....', '#...'])).pillars).toEqual([{ x: 0, y: 0, corner: 'sw' }]);
    expect(detectMapStructures(gridFromRows(['....', '....', '....', '...#'])).pillars).toEqual([{ x: 0, y: 0, corner: 'se' }]);
  });

  it('reads the post at the end of a fence as a pillar beside the fence\'s wall', () => {
    const found = detectMapStructures(gridFromRows(['........', '........', '........', '...#####']));
    expect(found.pillars).toEqual([{ x: 0, y: 0, corner: 'se' }]);
    expect(found.walls).toEqual([{ x: 1, y: -1, side: 'north', farSide: true }]);
  });

  it('does not count the corner pixels a wall or diagonal already uses', () => {
    expect(detectMapStructures(gridFromRows(['####', '....', '....', '....'])).pillars).toEqual([]);
    expect(detectMapStructures(gridFromRows(['...#', '..#.', '.#..', '#...'])).pillars).toEqual([]);
  });

  it('leaves the other pixels of a pillar tile alone', () => {
    const found = detectMapStructures(gridFromRows(['....', '.#..', '....', '....']));
    expect(found.pillars).toEqual([]);
  });
});

describe('detectMapStructures corners of buildings', () => {
  it('reads two walls meeting at a corner as two walls and no pillar', () => {
    const found = detectMapStructures(gridFromRows(['####', '#...', '#...', '#...']));
    expect(found.walls).toEqual([
      { x: 0, y: 0, side: 'north' },
      { x: -1, y: 0, side: 'east', farSide: true },
    ]);
    expect(found.pillars).toEqual([]);
  });
});

describe('describeStructureCounts', () => {
  it('names what was found', () => {
    const found = detectMapStructures(gridFromRows(['####', '....', '....', '...#']));
    expect(describeStructureCounts(countStructures(found))).toBe('1 wall, 1 pillar');
  });

  it('says nothing when there is nothing', () => {
    expect(describeStructureCounts(countStructures({}))).toBe('nothing');
  });
});
