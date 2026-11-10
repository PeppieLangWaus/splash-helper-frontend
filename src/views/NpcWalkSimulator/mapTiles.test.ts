import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TILE_BASE_URL,
  MAX_ZOOM_LEVEL,
  MIN_ZOOM_LEVEL,
  gameTileBoundsOf,
  hasIconFreeTiles,
  tileImageUrl,
  tileImagesCovering,
  worldRectOfTileImage,
  zoomLevelForScreenPixelsPerTile,
} from './mapTiles';

const LUMBRIDGE_CASTLE = { x: 3222, y: 3218 };
const CELL = 24;

describe('zoomLevelForScreenPixelsPerTile', () => {
  it('uses the sharpest level at 32 pixels per tile and above', () => {
    expect(zoomLevelForScreenPixelsPerTile(32)).toBe(MAX_ZOOM_LEVEL);
    expect(zoomLevelForScreenPixelsPerTile(500)).toBe(MAX_ZOOM_LEVEL);
  });

  it('drops a level each time the tiles halve in size', () => {
    expect(zoomLevelForScreenPixelsPerTile(16)).toBe(MAX_ZOOM_LEVEL - 1);
    expect(zoomLevelForScreenPixelsPerTile(8)).toBe(MAX_ZOOM_LEVEL - 2);
  });

  it('never goes below the coarsest level', () => {
    expect(zoomLevelForScreenPixelsPerTile(0.01)).toBe(MIN_ZOOM_LEVEL);
  });
});

describe('tileImagesCovering', () => {
  it('finds the image holding Lumbridge castle at the sharpest level', () => {
    const bounds = { minX: LUMBRIDGE_CASTLE.x, maxX: LUMBRIDGE_CASTLE.x, minY: LUMBRIDGE_CASTLE.y, maxY: LUMBRIDGE_CASTLE.y };
    expect(tileImagesCovering(bounds, MAX_ZOOM_LEVEL, 0)).toEqual([{ plane: 0, zoomLevel: 11, column: 282, row: 250 }]);
  });

  it('finds the parent image one level out', () => {
    const bounds = { minX: LUMBRIDGE_CASTLE.x, maxX: LUMBRIDGE_CASTLE.x, minY: LUMBRIDGE_CASTLE.y, maxY: LUMBRIDGE_CASTLE.y };
    expect(tileImagesCovering(bounds, 10, 0)).toEqual([{ plane: 0, zoomLevel: 10, column: 141, row: 125 }]);
  });

  it('returns every image an area touches', () => {
    const images = tileImagesCovering({ minX: 960, maxX: 975, minY: 1216, maxY: 1223 }, MAX_ZOOM_LEVEL, 2);
    expect(images.map((image) => [image.column, image.row])).toEqual([
      [0, 0],
      [1, 0],
    ]);
    expect(images.every((image) => image.plane === 2)).toBe(true);
  });

  it('skips areas that would need an unreasonable number of images', () => {
    expect(tileImagesCovering({ minX: 960, maxX: 20000, minY: 1216, maxY: 20000 }, MAX_ZOOM_LEVEL, 0)).toEqual([]);
  });
});

describe('gameTileBoundsOf', () => {
  it('shifts simulator tiles by the anchor', () => {
    expect(gameTileBoundsOf({ minX: -2, maxX: 3, minY: -1, maxY: 4 }, { x: 100, y: 200, plane: 0 })).toEqual({
      minX: 98,
      maxX: 103,
      minY: 199,
      maxY: 204,
    });
  });
});

describe('worldRectOfTileImage', () => {
  it('lines the image up with the simulator tiles it covers', () => {
    const anchor = { ...LUMBRIDGE_CASTLE, plane: 0 };
    const rect = worldRectOfTileImage({ plane: 0, zoomLevel: 11, column: 282, row: 250 }, anchor, CELL);
    const imageLeftTile = 960 + 282 * 8 - anchor.x;
    const imageBottomTile = 1216 + 250 * 8 - anchor.y;
    expect(rect.left).toBe(imageLeftTile * CELL);
    expect(rect.size).toBe(8 * CELL);
    expect(rect.top).toBe(-(imageBottomTile + 8) * CELL);
  });

  it('covers four times the area one level out', () => {
    const rect = worldRectOfTileImage({ plane: 0, zoomLevel: 10, column: 0, row: 0 }, { x: 960, y: 1216, plane: 0 }, CELL);
    expect(rect.size).toBe(16 * CELL);
    expect(rect.left).toBe(0);
    expect(rect.top).toBe(-16 * CELL);
  });
});

describe('tileImageUrl', () => {
  it('names the plane, level, column and row', () => {
    expect(tileImageUrl(DEFAULT_TILE_BASE_URL, { plane: 1, zoomLevel: 9, column: 3, row: 4 })).toBe(
      `${DEFAULT_TILE_BASE_URL}/1/9/3/4.png`,
    );
  });
});

describe('hasIconFreeTiles', () => {
  it('needs the tile set to be hosted', () => {
    expect(hasIconFreeTiles(undefined, 0)).toBe(false);
    expect(hasIconFreeTiles('', 0)).toBe(false);
    expect(hasIconFreeTiles('https://tiles.example.com/noicons', 0)).toBe(true);
  });

  it('only covers the ground floor', () => {
    expect(hasIconFreeTiles('https://tiles.example.com/noicons', 1)).toBe(false);
  });
});
