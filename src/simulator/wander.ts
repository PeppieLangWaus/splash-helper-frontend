import { randomInt } from './rng';
import type { Rng } from './rng';
import { sameTile } from './tile';
import type { Tile, TileBounds } from './tile';

interface DestinationParams {
  rng: Rng;
  current: Tile;
  size: number;
  bounds: TileBounds;
}

export function pickWanderDestination({ rng, current, size, bounds }: DestinationParams): Tile | null {
  const x = randomInt(rng, bounds.minX, bounds.maxX - (size - 1));
  const y = randomInt(rng, bounds.minY, bounds.maxY - (size - 1));
  const destination = { x, y };
  return sameTile(destination, current) ? null : destination;
}
