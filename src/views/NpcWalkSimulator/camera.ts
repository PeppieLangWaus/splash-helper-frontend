export interface Camera {
  zoom: number;
  panX: number;
  panY: number;
}

export interface ViewInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type CompassDirection = 'north' | 'east' | 'south' | 'west';
export type QuarterTurns = 0 | 1 | 2 | 3;

export const COMPASS_DIRECTIONS: readonly CompassDirection[] = ['north', 'east', 'south', 'west'];

const CLOCKWISE_TURNS_WITH_AT_TOP: Record<CompassDirection, QuarterTurns> = { north: 0, west: 1, south: 2, east: 3 };

export function turnsForTop(top: CompassDirection): QuarterTurns {
  return CLOCKWISE_TURNS_WITH_AT_TOP[top];
}

/** Turns a point clockwise on screen (y grows downwards) by quarter turns about the origin. */
export function rotatePoint(turns: QuarterTurns, x: number, y: number): { x: number; y: number } {
  if (turns === 1) return { x: 0 - y, y: x };
  if (turns === 2) return { x: 0 - x, y: 0 - y };
  if (turns === 3) return { x: y, y: 0 - x };
  return { x, y };
}

function oppositeTurns(turns: QuarterTurns): QuarterTurns {
  return ((4 - turns) % 4) as QuarterTurns;
}

export function rotatedRect(turns: QuarterTurns, rect: WorldRect): WorldRect {
  const corners = [
    rotatePoint(turns, rect.x, rect.y),
    rotatePoint(turns, rect.x + rect.width, rect.y + rect.height),
  ];
  const minX = Math.min(corners[0].x, corners[1].x);
  const minY = Math.min(corners[0].y, corners[1].y);
  return { x: minX, y: minY, width: Math.abs(corners[1].x - corners[0].x), height: Math.abs(corners[1].y - corners[0].y) };
}

export const VIEW_INSETS: ViewInsets = { top: 16, right: 76, bottom: 84, left: 16 };

const MIN_FIT_ZOOM = 0.05;

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitCamera(
  viewWidth: number,
  viewHeight: number,
  unrotatedWorld: WorldRect,
  insets: ViewInsets = VIEW_INSETS,
  turns: QuarterTurns = 0,
): Camera {
  if (viewWidth <= 0 || viewHeight <= 0) return { zoom: 1, panX: 0, panY: 0 };
  const world = rotatedRect(turns, unrotatedWorld);
  const availableWidth = viewWidth - insets.left - insets.right;
  const availableHeight = viewHeight - insets.top - insets.bottom;
  const zoom = Math.max(MIN_FIT_ZOOM, Math.min(availableWidth / world.width, availableHeight / world.height));
  return {
    zoom,
    panX: insets.left + (availableWidth - world.width * zoom) / 2 - world.x * zoom,
    panY: insets.top + (availableHeight - world.height * zoom) / 2 - world.y * zoom,
  };
}

export function zoomLimits(fit: Camera): { minZoom: number; maxZoom: number } {
  return { minZoom: fit.zoom * 0.1, maxZoom: Math.max(6, fit.zoom * 4) };
}

export function zoomCameraAt(
  camera: Camera,
  factor: number,
  anchorX: number,
  anchorY: number,
  minZoom: number,
  maxZoom: number,
): Camera {
  const zoom = Math.min(maxZoom, Math.max(minZoom, camera.zoom * factor));
  const scale = zoom / camera.zoom;
  return {
    zoom,
    panX: anchorX - (anchorX - camera.panX) * scale,
    panY: anchorY - (anchorY - camera.panY) * scale,
  };
}

export function screenToWorld(
  camera: Camera,
  screenX: number,
  screenY: number,
  turns: QuarterTurns = 0,
): { x: number; y: number } {
  return rotatePoint(oppositeTurns(turns), (screenX - camera.panX) / camera.zoom, (screenY - camera.panY) / camera.zoom);
}

/** The matrix entries (a, b, c, d) that draw world coordinates turned by `turns`, for `CanvasRenderingContext2D.setTransform`. */
export function rotationMatrix(turns: QuarterTurns): { a: number; b: number; c: number; d: number } {
  const xAxis = rotatePoint(turns, 1, 0);
  const yAxis = rotatePoint(turns, 0, 1);
  return { a: xAxis.x, b: xAxis.y, c: yAxis.x, d: yAxis.y };
}

export function visibleWorldBounds(
  camera: Camera,
  viewWidth: number,
  viewHeight: number,
  turns: QuarterTurns,
): { left: number; top: number; right: number; bottom: number } {
  const corners = [
    screenToWorld(camera, 0, 0, turns),
    screenToWorld(camera, viewWidth, 0, turns),
    screenToWorld(camera, 0, viewHeight, turns),
    screenToWorld(camera, viewWidth, viewHeight, turns),
  ];
  return {
    left: Math.min(...corners.map((corner) => corner.x)),
    top: Math.min(...corners.map((corner) => corner.y)),
    right: Math.max(...corners.map((corner) => corner.x)),
    bottom: Math.max(...corners.map((corner) => corner.y)),
  };
}

export function easeInOutCubic(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

/**
 * A camera part of the way from `from` to `to`. The point at the middle of the view glides in a straight line while the zoom changes
 * by a constant factor per step of progress, so a zoom-out and a zoom-in look equally fast and nothing swings sideways.
 */
export function interpolateCamera(from: Camera, to: Camera, progress: number, viewWidth: number, viewHeight: number, turns: QuarterTurns): Camera {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const fromCentre = screenToWorld(from, viewWidth / 2, viewHeight / 2, turns);
  const toCentre = screenToWorld(to, viewWidth / 2, viewHeight / 2, turns);
  const zoom = from.zoom * (to.zoom / from.zoom) ** progress;
  const centre = {
    x: fromCentre.x + (toCentre.x - fromCentre.x) * progress,
    y: fromCentre.y + (toCentre.y - fromCentre.y) * progress,
  };
  const turned = rotatePoint(turns, centre.x, centre.y);
  return { zoom, panX: viewWidth / 2 - turned.x * zoom, panY: viewHeight / 2 - turned.y * zoom };
}
