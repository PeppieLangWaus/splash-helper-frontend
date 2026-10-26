import { isEdgeBlocked, isWalkableTerrain } from './grid';
import type { TileGrid } from './grid';
import { enteredTiles, isWithinBounds } from './tile';
import type { Tile, TileBounds } from './tile';

const MAX_PREDICTED_STEPS = 256;

export interface MoveOptions {
  bounds?: TileBounds;
  opensDoors?: boolean;
}

export type FollowStep =
  | { kind: 'arrived' }
  | { kind: 'stuck' }
  | { kind: 'step'; to: Tile };

function canMoveOrthogonally(
  grid: TileGrid,
  southWest: Tile,
  size: number,
  dx: number,
  dy: number,
  { bounds, opensDoors = false }: MoveOptions,
): boolean {
  const destination = { x: southWest.x + dx, y: southWest.y + dy };
  return enteredTiles(southWest, destination, size).every(
    (tile) =>
      isWalkableTerrain(grid, tile, opensDoors) &&
      !isEdgeBlocked(grid, { x: tile.x - dx, y: tile.y - dy }, tile, opensDoors) &&
      (bounds === undefined || isWithinBounds(bounds, tile)),
  );
}

export function canStepThroughTerrain(
  grid: TileGrid,
  from: Tile,
  size: number,
  dx: number,
  dy: number,
  options: MoveOptions = {},
): boolean {
  if (dx === 0 || dy === 0) return canMoveOrthogonally(grid, from, size, dx, dy, options);

  const diagonalOptions = { bounds: options.bounds };
  const viaHorizontalFirst =
    canMoveOrthogonally(grid, from, size, dx, 0, diagonalOptions) &&
    canMoveOrthogonally(grid, { x: from.x + dx, y: from.y }, size, 0, dy, diagonalOptions);
  const viaVerticalFirst =
    canMoveOrthogonally(grid, from, size, 0, dy, diagonalOptions) &&
    canMoveOrthogonally(grid, { x: from.x, y: from.y + dy }, size, dx, 0, diagonalOptions);
  return viaHorizontalFirst && viaVerticalFirst;
}

/**
 * One step of the "dumb" pathfinder shared by NPC wandering and player follow-mode:
 * diagonal first, then horizontal, then vertical (only while the target is more than
 * one tile away). Ported from the movement order of RuneLite's
 * `WorldArea.calculateNextTravellingPoint` (BSD 2-Clause, Copyright (c) 2018 Woox).
 */
export function nextFollowStep(
  grid: TileGrid,
  from: Tile,
  size: number,
  target: Tile,
  options: MoveOptions = {},
): FollowStep {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  if (dx === 0 && dy === 0) return { kind: 'arrived' };

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const attempts: Array<[number, number]> = [[stepX, stepY]];
  if (dx !== 0) attempts.push([stepX, 0]);
  if (dy !== 0 && Math.max(Math.abs(dx), Math.abs(dy)) > 1) attempts.push([0, stepY]);

  for (const [attemptX, attemptY] of attempts) {
    if (canStepThroughTerrain(grid, from, size, attemptX, attemptY, options)) {
      return { kind: 'step', to: { x: from.x + attemptX, y: from.y + attemptY } };
    }
  }
  return { kind: 'stuck' };
}

export function predictPath(grid: TileGrid, from: Tile, size: number, waypoints: Tile[], options: MoveOptions = {}): Tile[] {
  const path: Tile[] = [];
  let current = from;
  for (const waypoint of waypoints) {
    for (let steps = 0; steps < MAX_PREDICTED_STEPS; steps++) {
      const step = nextFollowStep(grid, current, size, waypoint, options);
      if (step.kind === 'stuck') return path;
      if (step.kind === 'arrived') break;
      path.push(step.to);
      current = step.to;
    }
  }
  return path;
}
