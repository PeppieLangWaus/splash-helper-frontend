import { canStepThroughTerrain } from './followStep';
import { isInside, tileAt, tileIndex } from './grid';
import type { TileGrid } from './grid';
import type { Tile } from './tile';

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
const UNREACHED = -1;

interface Reachability {
  distance: Int32Array;
  parent: Int32Array;
}

function searchReachableTiles(grid: TileGrid, start: Tile): Reachability {
  const tileCount = grid.width * grid.height;
  const distance = new Int32Array(tileCount).fill(UNREACHED);
  const parent = new Int32Array(tileCount).fill(UNREACHED);
  const minX = Math.max(0, start.x - SEARCH_HALF_WINDOW);
  const maxX = Math.min(grid.width - 1, start.x + SEARCH_HALF_WINDOW - 1);
  const minY = Math.max(0, start.y - SEARCH_HALF_WINDOW);
  const maxY = Math.min(grid.height - 1, start.y + SEARCH_HALF_WINDOW - 1);

  const queue: Tile[] = [start];
  distance[tileIndex(grid, start)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const currentIndex = tileIndex(grid, current);
    for (const [dx, dy] of NEIGHBOUR_ORDER) {
      const next = { x: current.x + dx, y: current.y + dy };
      if (next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue;
      const nextIndex = tileIndex(grid, next);
      if (distance[nextIndex] !== UNREACHED) continue;
      if (!canStepThroughTerrain(grid, current, 1, dx, dy)) continue;
      distance[nextIndex] = distance[currentIndex] + 1;
      parent[nextIndex] = currentIndex;
      queue.push(next);
    }
  }
  return { distance, parent };
}

function chooseTargetIndex(grid: TileGrid, reachability: Reachability, clicked: Tile): number | null {
  if (isInside(grid, clicked)) {
    const clickedIndex = tileIndex(grid, clicked);
    if (reachability.distance[clickedIndex] !== UNREACHED) return clickedIndex;
  }

  let bestIndex: number | null = null;
  let bestSquaredDistance = Infinity;
  let bestPathLength = Infinity;
  for (let x = clicked.x - FALLBACK_RADIUS; x <= clicked.x + FALLBACK_RADIUS; x++) {
    for (let y = clicked.y - FALLBACK_RADIUS; y <= clicked.y + FALLBACK_RADIUS; y++) {
      const candidate = { x, y };
      if (!isInside(grid, candidate)) continue;
      const candidateIndex = tileIndex(grid, candidate);
      const pathLength = reachability.distance[candidateIndex];
      if (pathLength === UNREACHED || pathLength >= FALLBACK_MAX_PATH_LENGTH) continue;
      const squaredDistance = (x - clicked.x) ** 2 + (y - clicked.y) ** 2;
      const isCloser = squaredDistance < bestSquaredDistance;
      const isShorterTie = squaredDistance === bestSquaredDistance && pathLength < bestPathLength;
      if (isCloser || isShorterTie) {
        bestIndex = candidateIndex;
        bestSquaredDistance = squaredDistance;
        bestPathLength = pathLength;
      }
    }
  }
  return bestIndex;
}

function pathTo(grid: TileGrid, reachability: Reachability, targetIndex: number): Tile[] {
  const path: Tile[] = [];
  for (let index = targetIndex; index !== UNREACHED; index = reachability.parent[index]) {
    path.push(tileAt(grid, index));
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
  const targetIndex = chooseTargetIndex(grid, reachability, clicked);
  if (targetIndex === null || targetIndex === tileIndex(grid, from)) return [];
  const path = pathTo(grid, reachability, targetIndex);
  return extractCheckpoints(from, path).slice(0, MAX_CHECKPOINTS);
}
