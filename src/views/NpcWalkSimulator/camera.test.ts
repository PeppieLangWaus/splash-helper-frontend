import { describe, expect, it } from 'vitest';
import { fitCamera, screenToWorld, zoomCameraAt, zoomLimits } from './camera';

const noInsets = { top: 0, right: 0, bottom: 0, left: 0 };

describe('fitCamera', () => {
  it('scales the world to the tighter axis and centres it', () => {
    const camera = fitCamera(1000, 500, { x: 0, y: 0, width: 200, height: 200 }, noInsets);
    expect(camera.zoom).toBe(2.5);
    expect(camera.panX).toBe(250);
    expect(camera.panY).toBe(0);
  });

  it('keeps the world inside the insets', () => {
    const camera = fitCamera(1000, 800, { x: 0, y: 0, width: 600, height: 600 }, { top: 10, right: 100, bottom: 90, left: 20 });
    expect(camera.zoom).toBeCloseTo(1.1667, 3);
    expect(camera.panX).toBeGreaterThanOrEqual(20);
    expect(camera.panX + 600 * camera.zoom).toBeLessThanOrEqual(900);
  });

  it('falls back to an identity camera before the view has a size', () => {
    expect(fitCamera(0, 0, { x: 0, y: 0, width: 600, height: 600 })).toEqual({ zoom: 1, panX: 0, panY: 0 });
  });
});

describe('fitCamera with an offset world', () => {
  it('centres a rectangle that does not start at the origin', () => {
    const camera = fitCamera(1000, 500, { x: -300, y: -500, width: 200, height: 200 }, noInsets);
    expect(camera.zoom).toBe(2.5);
    const topLeft = { x: -300 * camera.zoom + camera.panX, y: -500 * camera.zoom + camera.panY };
    expect(topLeft.x).toBe(250);
    expect(topLeft.y).toBe(0);
  });
});

describe('zoomCameraAt', () => {
  it('keeps the world point under the cursor fixed', () => {
    const camera = { zoom: 1, panX: 40, panY: 25 };
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(camera, anchor.x, anchor.y);

    const zoomed = zoomCameraAt(camera, 1.8, anchor.x, anchor.y, 0.1, 10);
    const after = screenToWorld(zoomed, anchor.x, anchor.y);

    expect(zoomed.zoom).toBeCloseTo(1.8);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('stops at the zoom limits', () => {
    const camera = { zoom: 1, panX: 0, panY: 0 };
    expect(zoomCameraAt(camera, 100, 0, 0, 0.5, 4).zoom).toBe(4);
    expect(zoomCameraAt(camera, 0.001, 0, 0, 0.5, 4).zoom).toBe(0.5);
  });
});

describe('zoomLimits', () => {
  it('allows zooming far out from the fit and in well past it', () => {
    expect(zoomLimits({ zoom: 0.8, panX: 0, panY: 0 })).toEqual({ minZoom: 0.08000000000000002, maxZoom: 6 });
    expect(zoomLimits({ zoom: 3, panX: 0, panY: 0 }).maxZoom).toBe(12);
  });
});
