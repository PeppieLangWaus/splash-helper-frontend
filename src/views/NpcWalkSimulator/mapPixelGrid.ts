import type { TileBounds } from '../../simulator/tile';
import { canHideMapIcons, iconFreeTileUrl } from './mapLayer';
import { MAX_ZOOM_LEVEL, gameTileBoundsOf, tileImagesCovering, worldRectOfTileImage } from './mapTiles';
import type { MapAnchor, MapTileImage } from './mapTiles';
import { DOOR_PIXEL, NO_PIXEL, PIXELS_PER_TILE, WALL_PIXEL, createMapPixelGrid, pixelIndex } from './mapStructures';
import type { MapPixel, MapPixelGrid } from './mapStructures';

const IMAGE_PIXELS = 256;
const IMAGE_PIXELS_PER_MAP_PIXEL = 8;
const IMAGE_PIXELS_PER_TILE = PIXELS_PER_TILE * IMAGE_PIXELS_PER_MAP_PIXEL;
const TILES_PER_IMAGE = IMAGE_PIXELS / IMAGE_PIXELS_PER_TILE;
const MAP_PIXEL_CENTRE_OFFSET = IMAGE_PIXELS_PER_MAP_PIXEL / 2 - 1;

const WALL_SHADE = 204;

/** The map draws walls light grey and doors red; everything else is terrain, objects or text. */
export function classifyMapColour(red: number, green: number, blue: number): MapPixel {
  if (red !== WALL_SHADE) return NO_PIXEL;
  if (green === WALL_SHADE && blue === WALL_SHADE) return WALL_PIXEL;
  if (green === 0 && blue === 0) return DOOR_PIXEL;
  return NO_PIXEL;
}

/** Copies what a sharpest-level map image shows into the grid; each map pixel is an 8 x 8 block of the image. */
export function sampleTileImage(grid: MapPixelGrid, image: MapTileImage, anchor: MapAnchor, rgba: ArrayLike<number>): void {
  const rect = worldRectOfTileImage(image, anchor, 1);
  const firstTile = { x: Math.round(rect.left), y: -Math.round(rect.top) - TILES_PER_IMAGE };
  for (let column = 0; column < TILES_PER_IMAGE; column++) {
    for (let row = 0; row < TILES_PER_IMAGE; row++) {
      const tile = { x: firstTile.x + column, y: firstTile.y + row };
      const withinGrid = tile.x >= grid.bounds.minX && tile.x <= grid.bounds.maxX && tile.y >= grid.bounds.minY && tile.y <= grid.bounds.maxY;
      if (!withinGrid) continue;
      for (let subY = 0; subY < PIXELS_PER_TILE; subY++) {
        for (let subX = 0; subX < PIXELS_PER_TILE; subX++) {
          const imageX = (column * PIXELS_PER_TILE + subX) * IMAGE_PIXELS_PER_MAP_PIXEL + MAP_PIXEL_CENTRE_OFFSET;
          const imageY = (TILES_PER_IMAGE - 1 - row) * IMAGE_PIXELS_PER_TILE + (PIXELS_PER_TILE - 1 - subY) * IMAGE_PIXELS_PER_MAP_PIXEL + MAP_PIXEL_CENTRE_OFFSET;
          const offset = (imageY * IMAGE_PIXELS + imageX) * 4;
          grid.pixels[pixelIndex(grid, tile, subX, subY)] = classifyMapColour(rgba[offset], rgba[offset + 1], rgba[offset + 2]);
        }
      }
    }
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const element = new Image();
    element.crossOrigin = 'anonymous';
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error(`The map image ${url} could not be loaded.`));
    element.src = url;
  });
}

function pixelsOf(element: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = IMAGE_PIXELS;
  canvas.height = IMAGE_PIXELS;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot read map images.');
  context.drawImage(element, 0, 0);
  return context.getImageData(0, 0, IMAGE_PIXELS, IMAGE_PIXELS).data;
}

/** Reads the map's pixels for the given simulator tiles from the icon-free tiles, which hide no walls or doors. */
export async function loadMapPixelGrid(bounds: TileBounds, anchor: MapAnchor): Promise<MapPixelGrid> {
  if (!canHideMapIcons(anchor.plane)) throw new Error('The icon-free map tiles are not available for this map plane.');
  const images = tileImagesCovering(gameTileBoundsOf(bounds, anchor), MAX_ZOOM_LEVEL, anchor.plane);
  if (images.length === 0) throw new Error('That area is too large to import at once; choose a smaller one.');
  const grid = createMapPixelGrid(bounds);
  const loaded = await Promise.all(
    images.map(async (image) => {
      const url = iconFreeTileUrl(image);
      if (!url) throw new Error('The icon-free map tiles are not available.');
      try {
        return { image, element: await loadImage(url) };
      } catch {
        throw new Error('The icon-free map does not cover that whole area; it only reaches around Ardougne.');
      }
    }),
  );
  for (const { image, element } of loaded) sampleTileImage(grid, image, anchor, pixelsOf(element));
  return grid;
}
