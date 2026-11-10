import { describe, expect, it } from 'vitest';
import { easeInOutCubic, fitCamera, interpolateCamera, rotatePoint, rotationMatrix, screenToWorld, turnsForTop, visibleWorldBounds, zoomCameraAt, zoomLimits } from './camera';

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

describe('rotated views', () => {
  it.each([
    ['north', { x: 0, y: -1 }],
    ['east', { x: 1, y: 0 }],
    ['south', { x: 0, y: 1 }],
    ['west', { x: -1, y: 0 }],
  ] as const)('draws the world %s direction upwards when it is the top', (top, directionInWorld) => {
    expect(rotatePoint(turnsForTop(top), directionInWorld.x, directionInWorld.y)).toEqual({ x: 0, y: -1 });
  });

  it('screenToWorld undoes the rotation', () => {
    const camera = { zoom: 2, panX: 10, panY: 20 };
    for (const turns of [0, 1, 2, 3] as const) {
      const world = { x: 7, y: -3 };
      const rotated = rotatePoint(turns, world.x, world.y);
      const screen = { x: rotated.x * camera.zoom + camera.panX, y: rotated.y * camera.zoom + camera.panY };
      const back = screenToWorld(camera, screen.x, screen.y, turns);
      expect(back.x).toBeCloseTo(world.x);
      expect(back.y).toBeCloseTo(world.y);
    }
  });

  it('builds a canvas matrix that agrees with rotatePoint', () => {
    for (const turns of [0, 1, 2, 3] as const) {
      const { a, b, c, d } = rotationMatrix(turns);
      const rotated = rotatePoint(turns, 3, 5);
      expect({ x: a * 3 + c * 5, y: b * 3 + d * 5 }).toEqual(rotated);
    }
  });

  it('fits a wide world into a tall view once it is turned a quarter', () => {
    const world = { x: 0, y: 0, width: 400, height: 100 };
    const upright = fitCamera(500, 1000, world, noInsets, 0);
    const turned = fitCamera(500, 1000, world, noInsets, 1);
    expect(turned.zoom).toBeGreaterThan(upright.zoom);
    expect(turned.zoom).toBe(2.5);
  });

  it('reports the world area behind the screen', () => {
    const bounds = visibleWorldBounds({ zoom: 1, panX: 0, panY: 0 }, 200, 100, 1);
    expect(bounds.right - bounds.left).toBe(100);
    expect(bounds.bottom - bounds.top).toBe(200);
  });
});

describe('interpolateCamera', () => {
  const from = { zoom: 1, panX: 0, panY: 0 };
  const to = { zoom: 4, panX: -300, panY: -150 };

  it('starts at the first camera and ends at the second', () => {
    expect(interpolateCamera(from, to, 0, 400, 300, 0)).toEqual(from);
    expect(interpolateCamera(from, to, 1, 400, 300, 0)).toEqual(to);
  });

  it('changes the zoom by the same factor at each step of progress', () => {
    expect(interpolateCamera(from, to, 0.5, 400, 300, 0).zoom).toBeCloseTo(2);
  });

  it('moves the world point at the middle of the view in a straight line', () => {
    for (const turns of [0, 1, 2, 3] as const) {
      const start = screenToWorld(from, 200, 150, turns);
      const end = screenToWorld(to, 200, 150, turns);
      const middle = screenToWorld(interpolateCamera(from, to, 0.25, 400, 300, turns), 200, 150, turns);
      expect(middle.x).toBeCloseTo(start.x + (end.x - start.x) * 0.25);
      expect(middle.y).toBeCloseTo(start.y + (end.y - start.y) * 0.25);
    }
  });
});

describe('easeInOutCubic', () => {
  it('runs from 0 to 1, slowly at both ends', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.1)).toBeLessThan(0.1);
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.9);
  });
});
