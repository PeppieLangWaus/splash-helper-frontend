import type { TileBounds } from '../../simulator/tile';
import type { ViewInsets } from './camera';
import { isViewPath, viewPathOf } from './shareLink';

const EMBED_QUERY_PARAM = 'embed';

export const EMBED_VIEW_INSETS: ViewInsets = { top: 16, right: 16, bottom: 108, left: 16 };

/** How much closer an embedded scene is framed than the same scene on the full viewer, which has room to show everything. */
const EMBED_ZOOM_FACTOR = 1.6;

type SceneTarget = Parameters<typeof viewPathOf>[0];

export function embedViewPathOf(target: SceneTarget): string {
  return `${viewPathOf(target)}?${EMBED_QUERY_PARAM}=1`;
}

export function isEmbedLocation(): boolean {
  return isViewPath(window.location.pathname) && new URLSearchParams(window.location.search).has(EMBED_QUERY_PARAM);
}

/** The full read-only viewer for the scene this embedded page shows: the same address without the embed flag. */
export function fullViewerHref(): string {
  const params = new URLSearchParams(window.location.search);
  params.delete(EMBED_QUERY_PARAM);
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ''}`;
}

export function zoomedInBounds(bounds: TileBounds, factor: number = EMBED_ZOOM_FACTOR): TileBounds {
  const centreX = (bounds.minX + bounds.maxX + 1) / 2;
  const centreY = (bounds.minY + bounds.maxY + 1) / 2;
  const halfWidth = (bounds.maxX - bounds.minX + 1) / 2 / factor;
  const halfHeight = (bounds.maxY - bounds.minY + 1) / 2 / factor;
  return { minX: centreX - halfWidth, maxX: centreX + halfWidth - 1, minY: centreY - halfHeight, maxY: centreY + halfHeight - 1 };
}
