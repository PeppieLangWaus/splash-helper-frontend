import { describe, expect, it } from 'vitest';
import { classifyMapColour, sampleTileImage } from './mapPixelGrid';
import { DOOR_PIXEL, NO_PIXEL, WALL_PIXEL, createMapPixelGrid, detectMapStructures } from './mapStructures';

const IMAGE_PIXELS = 256;
const FIRST_IMAGE = { plane: 0, zoomLevel: 11, column: 0, row: 0 };
const FIRST_IMAGE_ANCHOR = { x: 960, y: 1216, plane: 0 };

function blankImage(): Uint8ClampedArray {
  return new Uint8ClampedArray(IMAGE_PIXELS * IMAGE_PIXELS * 4);
}

function paint(rgba: Uint8ClampedArray, left: number, top: number, width: number, height: number, colour: [number, number, number]): void {
  for (let y = top; y < top + height; y++) {
    for (let x = left; x < left + width; x++) {
      const offset = (y * IMAGE_PIXELS + x) * 4;
      rgba.set([...colour, 255], offset);
    }
  }
}

describe('classifyMapColour', () => {
  it('knows the wall and door colours', () => {
    expect(classifyMapColour(204, 204, 204)).toBe(WALL_PIXEL);
    expect(classifyMapColour(204, 0, 0)).toBe(DOOR_PIXEL);
  });

  it('ignores every other colour, including the icon backgrounds', () => {
    expect(classifyMapColour(191, 191, 191)).toBe(NO_PIXEL);
    expect(classifyMapColour(204, 100, 0)).toBe(NO_PIXEL);
    expect(classifyMapColour(0, 0, 1)).toBe(NO_PIXEL);
  });
});

describe('sampleTileImage', () => {
  it('reads a line along the top of a tile as that tile\'s north wall', () => {
    const rgba = blankImage();
    paint(rgba, 2 * 32, (7 - 3) * 32, 32, 8, [204, 204, 204]);
    const grid = createMapPixelGrid({ minX: 0, maxX: 7, minY: 0, maxY: 7 });
    sampleTileImage(grid, FIRST_IMAGE, FIRST_IMAGE_ANCHOR, rgba);
    expect(detectMapStructures(grid).walls).toEqual([{ x: 2, y: 3, side: 'north' }]);
  });

  it('reads a red line along the right of a tile as that tile\'s east door', () => {
    const rgba = blankImage();
    paint(rgba, 3 * 8, 7 * 32, 8, 32, [204, 0, 0]);
    const grid = createMapPixelGrid({ minX: 0, maxX: 7, minY: 0, maxY: 7 });
    sampleTileImage(grid, FIRST_IMAGE, FIRST_IMAGE_ANCHOR, rgba);
    expect(detectMapStructures(grid).doors).toEqual([{ x: 0, y: 0, side: 'east' }]);
  });

  it('puts the image where the anchor says', () => {
    const rgba = blankImage();
    paint(rgba, 0, 0, 32, 8, [204, 204, 204]);
    const anchor = { x: 960 + 10, y: 1216 + 20, plane: 0 };
    const grid = createMapPixelGrid({ minX: -10, maxX: -3, minY: -20, maxY: -13 });
    sampleTileImage(grid, FIRST_IMAGE, anchor, rgba);
    expect(detectMapStructures(grid).walls).toEqual([{ x: -10, y: -13, side: 'north' }]);
  });

  it('skips tiles outside the grid', () => {
    const rgba = blankImage();
    paint(rgba, 0, 0, IMAGE_PIXELS, 8, [204, 204, 204]);
    const grid = createMapPixelGrid({ minX: 100, maxX: 101, minY: 100, maxY: 101 });
    sampleTileImage(grid, FIRST_IMAGE, FIRST_IMAGE_ANCHOR, rgba);
    expect(detectMapStructures(grid).walls).toEqual([]);
  });
});
