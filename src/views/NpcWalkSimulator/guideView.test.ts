import { describe, expect, it } from 'vitest';
import { fitCamera } from './camera';
import { CELL_SIZE } from './drawSimulation';
import { FIT_GUIDE_VIEW, boundsOfTileRect, constrainedBounds, guideViewBounds, visibleTileBounds, worldRectOfTiles } from './guideView';

const sceneBounds = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
const players = [
  { id: 0, tile: { x: 4, y: -2 } },
  { id: 1, tile: { x: 7, y: 9 } },
];

describe('guideViewBounds', () => {
  it('shows the whole scene when fitting', () => {
    expect(guideViewBounds(FIT_GUIDE_VIEW, sceneBounds, players)).toBe(sceneBounds);
  });

  it('shows the chosen tiles when static', () => {
    const bounds = { minX: 1, maxX: 5, minY: 2, maxY: 6 };
    expect(guideViewBounds({ mode: 'static', bounds }, sceneBounds, players)).toBe(bounds);
  });

  it('centres on the followed player with the radius of tiles around them', () => {
    expect(guideViewBounds({ mode: 'follow', radius: 3, playerIndex: 1 }, sceneBounds, players)).toEqual({
      minX: 4,
      maxX: 10,
      minY: 6,
      maxY: 12,
    });
  });

  it('follows the first player when the chosen one no longer exists', () => {
    expect(guideViewBounds({ mode: 'follow', radius: 1, playerIndex: 5 }, sceneBounds, players)).toEqual({
      minX: 3,
      maxX: 5,
      minY: -3,
      maxY: -1,
    });
  });

  it('falls back to the whole scene when there is no player to follow', () => {
    expect(guideViewBounds({ mode: 'follow', radius: 4, playerIndex: 0 }, sceneBounds, [])).toBe(sceneBounds);
  });
});

describe('visibleTileBounds', () => {
  const noInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  it('returns the tiles a fitted camera was fitted to', () => {
    const bounds = { minX: -3, maxX: 6, minY: 2, maxY: 11 };
    const camera = fitCamera(1000, 1000, worldRectOfTiles(bounds), noInsets);
    expect(visibleTileBounds(camera, 1000, 1000, 0, noInsets)).toEqual(bounds);
  });

  it('only counts tiles that fit entirely', () => {
    const camera = { zoom: 1, panX: CELL_SIZE / 2, panY: 0 };
    const visible = visibleTileBounds(camera, CELL_SIZE * 4, CELL_SIZE * 2, 0, noInsets);
    expect(visible.minX).toBe(0);
    expect(visible.maxX).toBe(2);
  });

  it('leaves out the area under the floating menus', () => {
    const camera = { zoom: 1, panX: 0, panY: 0 };
    const visible = visibleTileBounds(camera, CELL_SIZE * 10, CELL_SIZE * 10, 0, { top: 0, right: CELL_SIZE * 2, bottom: 0, left: 0 });
    expect(visible.maxX).toBe(7);
  });
});

describe('constrainedBounds', () => {
  const bounds = { minX: 0, maxX: 10, minY: 0, maxY: 10 };

  it('applies an edit that keeps the bounds in order', () => {
    expect(constrainedBounds(bounds, 'maxX', 4)).toEqual({ ...bounds, maxX: 4 });
  });

  it('drags the opposite bound along when an edit would cross it', () => {
    expect(constrainedBounds(bounds, 'minX', 15)).toEqual({ ...bounds, minX: 15, maxX: 15 });
    expect(constrainedBounds(bounds, 'maxY', -5)).toEqual({ ...bounds, minY: -5, maxY: -5 });
  });
});

describe('boundsOfTileRect', () => {
  it('covers both corner tiles whichever way the box was dragged', () => {
    const expected = { minX: -2, maxX: 5, minY: 1, maxY: 4 };
    expect(boundsOfTileRect({ from: { x: -2, y: 1 }, to: { x: 5, y: 4 } })).toEqual(expected);
    expect(boundsOfTileRect({ from: { x: 5, y: 4 }, to: { x: -2, y: 1 } })).toEqual(expected);
  });

  it('is a single tile when the box was not dragged', () => {
    expect(boundsOfTileRect({ from: { x: 3, y: 3 }, to: { x: 3, y: 3 } })).toEqual({ minX: 3, maxX: 3, minY: 3, maxY: 3 });
  });
});
