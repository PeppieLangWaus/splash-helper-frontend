import { isInMeleeRange } from './combat';
import { canStepThroughTerrain } from './followStep';
import { tileFromKey, tileKey } from './grid';
import type { TileGrid } from './grid';
import type { Tile, TileBounds } from './tile';

const NEIGHBOUR_ORDER: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const SEARCH_HALF_WINDOW = 64;
const FALLBACK_RADIUS = 10;
const FALLBACK_MAX_PATH_LENGTH = 100;
const MAX_CHECKPOINTS = 25;

interface Reachability {
  distance: Map<number, number>;
  parent: Map<number, number>;
  goalKey: number | null;
}

export interface PathMovement {
  size?: number;
  bounds?: TileBounds;
  opensDoors?: boolean;
}

const PLAYER_MOVEMENT: PathMovement = { opensDoors: true };

/** Breadth-first search in the wiki's neighbour order; stops at the first tile that satisfies `isGoal`. */
function searchReachableTiles(
  grid: TileGrid,
  start: Tile,
  movement: PathMovement = PLAYER_MOVEMENT,
  isGoal?: (tile: Tile) => boolean,
): Reachability {
  const distance = new Map<number, number>([[tileKey(start), 0]]);
  const parent = new Map<number, number>();
  const minX = start.x - SEARCH_HALF_WINDOW;
  const maxX = start.x + SEARCH_HALF_WINDOW - 1;
  const minY = start.y - SEARCH_HALF_WINDOW;
  const maxY = start.y + SEARCH_HALF_WINDOW - 1;

  const size = movement.size ?? 1;
  const stepOptions = { opensDoors: movement.opensDoors, bounds: movement.bounds };
  let goalKey: number | null = null;
  const queue: Tile[] = [start];
  for (let head = 0; head < queue.length && goalKey === null; head++) {
    const current = queue[head];
    const currentKey = tileKey(current);
    for (const [dx, dy] of NEIGHBOUR_ORDER) {
      const next = { x: current.x + dx, y: current.y + dy };
      if (next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue;
      const nextKey = tileKey(next);
      if (distance.has(nextKey)) continue;
      if (!canStepThroughTerrain(grid, current, size, dx, dy, stepOptions)) continue;
      distance.set(nextKey, (distance.get(currentKey) ?? 0) + 1);
      parent.set(nextKey, currentKey);
      queue.push(next);
      if (isGoal?.(next)) {
        goalKey = nextKey;
        break;
      }
    }
  }
  return { distance, parent, goalKey };
}

function chooseTargetKey(reachability: Reachability, clicked: Tile): number | null {
  const clickedKey = tileKey(clicked);
  if (reachability.distance.has(clickedKey)) return clickedKey;

  let bestKey: number | null = null;
  let bestSquaredDistance = Infinity;
  let bestPathLength = Infinity;
  for (let x = clicked.x - FALLBACK_RADIUS; x <= clicked.x + FALLBACK_RADIUS; x++) {
    for (let y = clicked.y - FALLBACK_RADIUS; y <= clicked.y + FALLBACK_RADIUS; y++) {
      const candidateKey = tileKey({ x, y });
      const pathLength = reachability.distance.get(candidateKey);
      if (pathLength === undefined || pathLength >= FALLBACK_MAX_PATH_LENGTH) continue;
      const squaredDistance = (x - clicked.x) ** 2 + (y - clicked.y) ** 2;
      const isCloser = squaredDistance < bestSquaredDistance;
      const isShorterTie = squaredDistance === bestSquaredDistance && pathLength < bestPathLength;
      if (isCloser || isShorterTie) {
        bestKey = candidateKey;
        bestSquaredDistance = squaredDistance;
        bestPathLength = pathLength;
      }
    }
  }
  return bestKey;
}

function pathTo(reachability: Reachability, targetKey: number): Tile[] {
  const path: Tile[] = [];
  for (let key: number | undefined = targetKey; key !== undefined; key = reachability.parent.get(key)) {
    path.push(tileFromKey(key));
  }
  return path.reverse().slice(1);
}

export function extractCheckpoints(start: Tile, path: Tile[]): Tile[] {
  const checkpoints: Tile[] = [];
  let previous = start;
  for (let i = 0; i < path.length; i++) {
    const current = path[i];
    const next = path[i + 1];
    const isLast = next === undefined;
    const changesDirection =
      !isLast && (next.x - current.x !== current.x - previous.x || next.y - current.y !== current.y - previous.y);
    if (isLast || changesDirection) checkpoints.push(current);
    previous = current;
  }
  return checkpoints;
}

export function planPlayerRoute(grid: TileGrid, from: Tile, clicked: Tile): Tile[] {
  const reachability = searchReachableTiles(grid, from);
  const targetKey = chooseTargetKey(reachability, clicked);
  if (targetKey === null || targetKey === tileKey(from)) return [];
  const path = pathTo(reachability, targetKey);
  return extractCheckpoints(from, path).slice(0, MAX_CHECKPOINTS);
}

/** Route to the closest reachable tile (fewest steps, ties in neighbour order) that satisfies `isGoal`, or null when none can be reached. */
export function planRouteToNearestTile(grid: TileGrid, from: Tile, isGoal: (tile: Tile) => boolean): Tile[] | null {
  const { goalKey, parent, distance } = searchReachableTiles(grid, from, PLAYER_MOVEMENT, isGoal);
  if (goalKey === null) return null;
  return extractCheckpoints(from, pathTo({ distance, parent, goalKey }, goalKey)).slice(0, MAX_CHECKPOINTS);
}

/**
 * The tiles an NPC walks to reach melee range of `target`, found like a player's route to an entity: every tile beside the target
 * is requested and the shortest path wins. When none can be reached it heads for the reachable tile closest to the target.
 */
export function planPathIntoMeleeRange(grid: TileGrid, from: Tile, size: number, target: Tile, bounds?: TileBounds): Tile[] {
  const movement: PathMovement = { size, bounds, opensDoors: false };
  const reachability = searchReachableTiles(grid, from, movement, (tile) => isInMeleeRange(grid, target, tile, size));
  const goalKey = reachability.goalKey ?? chooseTargetKey(reachability, target);
  if (goalKey === null || goalKey === tileKey(from)) return [];
  return pathTo(reachability, goalKey);
}
