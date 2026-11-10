import {
  DEFAULT_TILE_BASE_URL,
  gameTileBoundsOf,
  hasIconFreeTiles,
  tileImageUrl,
  tileImagesCovering,
  worldRectOfTileImage,
  zoomLevelForScreenPixelsPerTile,
} from './mapTiles';
import type { MapAnchor, MapTileImage } from './mapTiles';

const MAX_CACHED_IMAGES = 512;
const SEAM_OVERLAP_DEVICE_PIXELS = 0.5;

const tileBaseUrl = (import.meta.env.VITE_TILE_BASE_URL as string | undefined) || DEFAULT_TILE_BASE_URL;
const iconFreeTileBaseUrl = (import.meta.env.VITE_TILE_NO_ICONS_BASE_URL as string | undefined) || undefined;

type ImageState = 'loading' | 'loaded' | 'missing';

interface CachedImage {
  element: HTMLImageElement;
  state: ImageState;
}

const cache = new Map<string, CachedImage>();
const loadListeners = new Set<() => void>();

export interface MapLayer {
  anchor: MapAnchor;
  icons: boolean;
}

export function iconFreeTileUrl(image: MapTileImage): string | null {
  return iconFreeTileBaseUrl ? tileImageUrl(iconFreeTileBaseUrl, image) : null;
}

/** Whether tiles without the map's icons are hosted for this plane, which decides if the icons can be switched off. */
export function canHideMapIcons(plane: number): boolean {
  return hasIconFreeTiles(iconFreeTileBaseUrl, plane);
}

export interface MapViewport {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Calls `listener` whenever a map image finishes loading, so the scene can be drawn again with it. */
export function subscribeToMapImageLoads(listener: () => void): () => void {
  loadListeners.add(listener);
  return () => {
    loadListeners.delete(listener);
  };
}

function notifyLoaded() {
  for (const listener of loadListeners) listener();
}

function evictOldestImage() {
  const oldest = cache.keys().next();
  if (!oldest.done) cache.delete(oldest.value);
}

function cachedImage(baseUrl: string, image: MapTileImage): CachedImage {
  const url = tileImageUrl(baseUrl, image);
  const existing = cache.get(url);
  if (existing) {
    cache.delete(url);
    cache.set(url, existing);
    return existing;
  }
  const entry: CachedImage = { element: new Image(), state: 'loading' };
  entry.element.onload = () => {
    entry.state = 'loaded';
    notifyLoaded();
  };
  entry.element.onerror = () => {
    entry.state = 'missing';
    notifyLoaded();
  };
  entry.element.src = url;
  cache.set(url, entry);
  if (cache.size > MAX_CACHED_IMAGES) evictOldestImage();
  return entry;
}

/** The icon-free tile when it is wanted and exists, otherwise the ordinary tile (the icon-free set covers only part of a plane). */
function loadedElementFor(image: MapTileImage, withoutIcons: boolean): HTMLImageElement | null {
  if (withoutIcons && iconFreeTileBaseUrl) {
    const iconFree = cachedImage(iconFreeTileBaseUrl, image);
    if (iconFree.state === 'loaded') return iconFree.element;
    if (iconFree.state === 'loading') return null;
  }
  const ordinary = cachedImage(tileBaseUrl, image);
  return ordinary.state === 'loaded' ? ordinary.element : null;
}

function gameBoundsInView(viewport: MapViewport, anchor: MapAnchor, tileWorldSize: number) {
  return gameTileBoundsOf(
    {
      minX: Math.floor(viewport.left / tileWorldSize) - 1,
      maxX: Math.ceil(viewport.right / tileWorldSize) + 1,
      minY: Math.floor(-viewport.bottom / tileWorldSize) - 1,
      maxY: Math.ceil(-viewport.top / tileWorldSize) + 1,
    },
    anchor,
  );
}

/** Draws the game's map under the simulator, one tile of it per `tileWorldSize` units. */
export function drawMapTiles(ctx: CanvasRenderingContext2D, layer: MapLayer, viewport: MapViewport, zoom: number, tileWorldSize: number): void {
  const devicePixelRatio = window.devicePixelRatio || 1;
  const zoomLevel = zoomLevelForScreenPixelsPerTile(zoom * devicePixelRatio * tileWorldSize);
  const overlap = SEAM_OVERLAP_DEVICE_PIXELS / (zoom * devicePixelRatio);
  const bounds = gameBoundsInView(viewport, layer.anchor, tileWorldSize);
  const withoutIcons = !layer.icons && canHideMapIcons(layer.anchor.plane);
  for (const image of tileImagesCovering(bounds, zoomLevel, layer.anchor.plane)) {
    const element = loadedElementFor(image, withoutIcons);
    if (!element) continue;
    const rect = worldRectOfTileImage(image, layer.anchor, tileWorldSize);
    ctx.drawImage(element, rect.left, rect.top, rect.size + overlap, rect.size + overlap);
  }
}
