import type { Tile, TileBounds } from '../../simulator/tile';
import { screenToWorld, VIEW_INSETS } from './camera';
import type { Camera, QuarterTurns, ViewInsets, WorldRect } from './camera';
import { CELL_SIZE } from './drawSimulation';
import type { TileRect } from './selection';

export const MIN_FOLLOW_RADIUS = 2;
export const MAX_FOLLOW_RADIUS = 30;
export const DEFAULT_FOLLOW_RADIUS = 8;

const ROUNDING_TOLERANCE = 1e-6;

export type GuideView =
  | { mode: 'fit' }
  | { mode: 'follow'; radius: number; playerIndex: number }
  | { mode: 'static'; bounds: TileBounds };

export const FIT_GUIDE_VIEW: GuideView = { mode: 'fit' };

interface TrackedPlayer {
  id: number;
  tile: Tile;
}

export function guideViewBounds(view: GuideView, sceneBounds: TileBounds, players: ReadonlyArray<TrackedPlayer>): TileBounds {
  if (view.mode === 'static') return view.bounds;
  if (view.mode === 'follow') {
    const followed = players.find((player) => player.id === view.playerIndex) ?? players[0];
    if (followed) {
      const { x, y } = followed.tile;
      return { minX: x - view.radius, maxX: x + view.radius, minY: y - view.radius, maxY: y + view.radius };
    }
  }
  return sceneBounds;
}

export function worldRectOfTiles(bounds: TileBounds): WorldRect {
  return {
    x: bounds.minX * CELL_SIZE,
    y: -(bounds.maxY + 1) * CELL_SIZE,
    width: (bounds.maxX - bounds.minX + 1) * CELL_SIZE,
    height: (bounds.maxY - bounds.minY + 1) * CELL_SIZE,
  };
}

function withoutNegativeZero(value: number): number {
  return value + 0;
}

/** The tiles that lie completely inside the part of the view that is not covered by the floating menus. */
export function visibleTileBounds(
  camera: Camera,
  viewWidth: number,
  viewHeight: number,
  turns: QuarterTurns,
  insets: ViewInsets = VIEW_INSETS,
): TileBounds {
  const corners = [
    screenToWorld(camera, insets.left, insets.top, turns),
    screenToWorld(camera, viewWidth - insets.right, insets.top, turns),
    screenToWorld(camera, insets.left, viewHeight - insets.bottom, turns),
    screenToWorld(camera, viewWidth - insets.right, viewHeight - insets.bottom, turns),
  ];
  const left = Math.min(...corners.map((corner) => corner.x));
  const right = Math.max(...corners.map((corner) => corner.x));
  const top = Math.min(...corners.map((corner) => corner.y));
  const bottom = Math.max(...corners.map((corner) => corner.y));
  const minX = withoutNegativeZero(Math.ceil(left / CELL_SIZE - ROUNDING_TOLERANCE));
  const minY = withoutNegativeZero(Math.ceil(-bottom / CELL_SIZE - ROUNDING_TOLERANCE));
  return {
    minX,
    maxX: Math.max(minX, Math.floor(right / CELL_SIZE + ROUNDING_TOLERANCE) - 1),
    minY,
    maxY: Math.max(minY, Math.floor(-top / CELL_SIZE + ROUNDING_TOLERANCE) - 1),
  };
}

export function boundsOfTileRect({ from, to }: TileRect): TileBounds {
  return {
    minX: Math.min(from.x, to.x),
    maxX: Math.max(from.x, to.x),
    minY: Math.min(from.y, to.y),
    maxY: Math.max(from.y, to.y),
  };
}

/** Keeps the lower bound of each axis at or below the upper one by moving the other bound along with the one that was edited. */
export function constrainedBounds(bounds: TileBounds, edited: keyof TileBounds, value: number): TileBounds {
  const next = { ...bounds, [edited]: value };
  if (next.minX > next.maxX) return edited === 'minX' ? { ...next, maxX: value } : { ...next, minX: value };
  if (next.minY > next.maxY) return edited === 'minY' ? { ...next, maxY: value } : { ...next, minY: value };
  return next;
}
