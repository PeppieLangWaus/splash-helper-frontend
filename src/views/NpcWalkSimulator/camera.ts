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

export const VIEW_INSETS: ViewInsets = { top: 16, right: 76, bottom: 84, left: 16 };

const MIN_FIT_ZOOM = 0.05;

export interface WorldRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function fitCamera(viewWidth: number, viewHeight: number, world: WorldRect, insets: ViewInsets = VIEW_INSETS): Camera {
  if (viewWidth <= 0 || viewHeight <= 0) return { zoom: 1, panX: 0, panY: 0 };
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

export function screenToWorld(camera: Camera, screenX: number, screenY: number): { x: number; y: number } {
  return { x: (screenX - camera.panX) / camera.zoom, y: (screenY - camera.panY) / camera.zoom };
}
