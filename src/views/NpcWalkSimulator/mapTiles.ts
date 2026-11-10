import type { TileBounds } from '../../simulator/tile';

export const MIN_ZOOM_LEVEL = 4;
export const MAX_ZOOM_LEVEL = 11;
export const MAX_PLANE = 3;

const IMAGE_PIXELS = 256;
const SCREEN_PIXELS_PER_TILE_AT_MAX_ZOOM = 32;
const TILES_PER_IMAGE_AT_MAX_ZOOM = IMAGE_PIXELS / SCREEN_PIXELS_PER_TILE_AT_MAX_ZOOM;
const FIRST_COLUMN_TILE_X = 960;
const FIRST_ROW_TILE_Y = 1216;
const MAX_TILES_PER_DRAW = 600;

/** The only plane the icon-free tile set is generated for. */
export const ICON_FREE_PLANE = 0;

export const DEFAULT_TILE_BASE_URL = 'https://raw.githubusercontent.com/Explv/osrs_map_tiles/master';

/** The game tile that simulator tile (0, 0) stands on. */
export interface MapAnchor {
  x: number;
  y: number;
  plane: number;
}

export interface MapTileImage {
  plane: number;
  zoomLevel: number;
  column: number;
  row: number;
}

export interface WorldRect {
  left: number;
  top: number;
  size: number;
}

function gameTilesPerImage(zoomLevel: number): number {
  return TILES_PER_IMAGE_AT_MAX_ZOOM * 2 ** (MAX_ZOOM_LEVEL - zoomLevel);
}

export function zoomLevelForScreenPixelsPerTile(screenPixelsPerTile: number): number {
  const level = Math.round(MAX_ZOOM_LEVEL + Math.log2(screenPixelsPerTile / SCREEN_PIXELS_PER_TILE_AT_MAX_ZOOM));
  return Math.min(MAX_ZOOM_LEVEL, Math.max(MIN_ZOOM_LEVEL, level));
}

export function gameTileBoundsOf(simulatorBounds: TileBounds, anchor: MapAnchor): TileBounds {
  return {
    minX: simulatorBounds.minX + anchor.x,
    maxX: simulatorBounds.maxX + anchor.x,
    minY: simulatorBounds.minY + anchor.y,
    maxY: simulatorBounds.maxY + anchor.y,
  };
}

export function tileImagesCovering(gameBounds: TileBounds, zoomLevel: number, plane: number): MapTileImage[] {
  const span = gameTilesPerImage(zoomLevel);
  const firstColumn = Math.max(0, Math.floor((gameBounds.minX - FIRST_COLUMN_TILE_X) / span));
  const lastColumn = Math.floor((gameBounds.maxX - FIRST_COLUMN_TILE_X) / span);
  const firstRow = Math.max(0, Math.floor((gameBounds.minY - FIRST_ROW_TILE_Y) / span));
  const lastRow = Math.floor((gameBounds.maxY - FIRST_ROW_TILE_Y) / span);
  if ((lastColumn - firstColumn + 1) * (lastRow - firstRow + 1) > MAX_TILES_PER_DRAW) return [];
  const images: MapTileImage[] = [];
  for (let column = firstColumn; column <= lastColumn; column++) {
    for (let row = firstRow; row <= lastRow; row++) images.push({ plane, zoomLevel, column, row });
  }
  return images;
}

export function tileImageUrl(baseUrl: string, image: MapTileImage): string {
  return `${baseUrl}/${image.plane}/${image.zoomLevel}/${image.column}/${image.row}.png`;
}

/** Where an image sits in the simulator's world, whose y axis points up and whose tiles are `tileWorldSize` wide. */
export function worldRectOfTileImage(image: MapTileImage, anchor: MapAnchor, tileWorldSize: number): WorldRect {
  const span = gameTilesPerImage(image.zoomLevel);
  const gameLeft = FIRST_COLUMN_TILE_X + image.column * span;
  const gameBottom = FIRST_ROW_TILE_Y + image.row * span;
  return {
    left: (gameLeft - anchor.x) * tileWorldSize,
    top: -(gameBottom + span - anchor.y) * tileWorldSize,
    size: span * tileWorldSize,
  };
}

/** Whether the icon-free tiles are hosted and cover this plane, so the map can be drawn without its icons. */
export function hasIconFreeTiles(iconFreeBaseUrl: string | undefined, plane: number): boolean {
  return Boolean(iconFreeBaseUrl) && plane === ICON_FREE_PLANE;
}
