import { canonicalPillar } from '../../simulator/grid';
import type { Pillar, PillarKey, WallEdge } from '../../simulator/grid';
import type { SimulationSetup, SimulationState } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import {
  findDoorAt,
  hasObstacleAt,
  isOccupiedByEntity,
  nextDiagonalSwing,
  nextDoorSwing,
  sameEdge,
  swingFields,
  withMovedPlayer,
  withMovedSpawn,
  withNpcStart,
  withoutNpc,
  withoutPlayer,
} from './editorTools';
import type { PointerTarget } from './pointerTarget';

export type Selectable =
  | { kind: 'npc'; index: number }
  | { kind: 'spawn'; index: number }
  | { kind: 'player'; index: number }
  | { kind: 'obstacle'; tile: Tile }
  | { kind: 'pillar'; pillar: Pillar }
  | { kind: 'wall'; edge: WallEdge }
  | { kind: 'door'; edge: WallEdge }
  | { kind: 'diagonal-wall'; tile: Tile }
  | { kind: 'diagonal-door'; tile: Tile };

export interface TileRect {
  from: Tile;
  to: Tile;
}

/** Where the movable creatures stand right now, which is their starting tile until the run has advanced. */
export interface EntityPositions {
  npcTiles: ReadonlyArray<Tile>;
  playerTiles: ReadonlyArray<Tile>;
}

export function positionsOfSetup(setup: SimulationSetup): EntityPositions {
  return {
    npcTiles: setup.npcs.map((npc) => npc.start ?? npc.spawn),
    playerTiles: setup.players.map((player) => player.tile),
  };
}

export function positionsOfSimulation(simulation: SimulationState): EntityPositions {
  return {
    npcTiles: simulation.npcs.map((npc) => npc.tile),
    playerTiles: simulation.players.map((player) => player.tile),
  };
}

export function selectableKey(item: Selectable): string {
  switch (item.kind) {
    case 'npc':
    case 'spawn':
    case 'player':
      return `${item.kind}:${item.index}`;
    case 'obstacle':
    case 'diagonal-wall':
    case 'diagonal-door':
      return `${item.kind}:${item.tile.x},${item.tile.y}`;
    case 'pillar':
      return `pillar:${item.pillar.x},${item.pillar.y},${item.pillar.corner}`;
    case 'wall':
    case 'door':
      return `${item.kind}:${item.edge.x},${item.edge.y},${item.edge.side}`;
  }
}

export function includesSelectable(items: ReadonlyArray<Selectable>, item: Selectable): boolean {
  const key = selectableKey(item);
  return items.some((existing) => selectableKey(existing) === key);
}

export function toggleSelectable(items: ReadonlyArray<Selectable>, item: Selectable): Selectable[] {
  const key = selectableKey(item);
  return includesSelectable(items, item) ? items.filter((existing) => selectableKey(existing) !== key) : [...items, item];
}

export function mergeSelectables(items: ReadonlyArray<Selectable>, additions: ReadonlyArray<Selectable>): Selectable[] {
  return additions.reduce<Selectable[]>((merged, item) => (includesSelectable(merged, item) ? merged : [...merged, item]), [...items]);
}

function edgeOf(edge: WallEdge): WallEdge {
  return { x: edge.x, y: edge.y, side: edge.side, ...(edge.farSide ? { farSide: true } : {}) };
}

function standingInNearTile<T extends WallEdge>(piece: T): T {
  const moved = { ...piece };
  delete moved.farSide;
  return moved;
}

function sameCorner(a: PillarKey, b: PillarKey): boolean {
  return a.x === b.x && a.y === b.y && a.corner === b.corner;
}

function spawnIsSeparate(setup: SimulationSetup, positions: EntityPositions, index: number): boolean {
  return !sameTile(setup.npcs[index].spawn, positions.npcTiles[index] ?? setup.npcs[index].spawn);
}

/** The thing under the pointer, preferring creatures over scenery and fine pieces (edges, corners) over whole tiles. */
export function selectableAt(setup: SimulationSetup, positions: EntityPositions, target: PointerTarget): Selectable | null {
  const { tile } = target;
  const playerIndex = positions.playerTiles.findIndex((candidate) => sameTile(candidate, tile));
  if (playerIndex !== -1) return { kind: 'player', index: playerIndex };
  const npcIndex = positions.npcTiles.findIndex((candidate) => sameTile(candidate, tile));
  if (npcIndex !== -1) return { kind: 'npc', index: npcIndex };
  const spawnIndex = setup.npcs.findIndex((npc, index) => sameTile(npc.spawn, tile) && spawnIsSeparate(setup, positions, index));
  if (spawnIndex !== -1) return { kind: 'spawn', index: spawnIndex };

  if (target.isNearEdge) {
    const door = findDoorAt(setup, target.nearestEdge);
    if (door) return { kind: 'door', edge: edgeOf(door) };
    const wall = (setup.walls ?? []).find((candidate) => sameEdge(candidate, target.nearestEdge));
    if (wall) return { kind: 'wall', edge: edgeOf(wall) };
  }
  if (target.isNearCorner) {
    const key = canonicalPillar(tile, target.nearestCorner);
    const pillar = (setup.pillars ?? []).find((existing) => sameCorner(canonicalPillar(existing, existing.corner), key));
    if (pillar) return { kind: 'pillar', pillar };
  }
  if ((setup.diagonalDoors ?? []).some((door) => sameTile(door, tile))) return { kind: 'diagonal-door', tile: { x: tile.x, y: tile.y } };
  if ((setup.diagonalWalls ?? []).some((wall) => sameTile(wall, tile))) return { kind: 'diagonal-wall', tile: { x: tile.x, y: tile.y } };
  if (setup.blockedTiles.some((obstacle) => sameTile(obstacle, tile))) return { kind: 'obstacle', tile: { x: tile.x, y: tile.y } };
  return null;
}

function isInside({ from, to }: TileRect, tile: Tile): boolean {
  return (
    tile.x >= Math.min(from.x, to.x) &&
    tile.x <= Math.max(from.x, to.x) &&
    tile.y >= Math.min(from.y, to.y) &&
    tile.y <= Math.max(from.y, to.y)
  );
}

export function selectablesInRect(setup: SimulationSetup, positions: EntityPositions, rect: TileRect): Selectable[] {
  const found: Selectable[] = [];
  positions.playerTiles.forEach((tile, index) => isInside(rect, tile) && found.push({ kind: 'player', index }));
  positions.npcTiles.forEach((tile, index) => isInside(rect, tile) && found.push({ kind: 'npc', index }));
  setup.npcs.forEach((npc, index) => {
    if (spawnIsSeparate(setup, positions, index) && isInside(rect, npc.spawn)) found.push({ kind: 'spawn', index });
  });
  for (const door of setup.doors ?? []) if (isInside(rect, door)) found.push({ kind: 'door', edge: edgeOf(door) });
  for (const wall of setup.walls ?? []) if (isInside(rect, wall)) found.push({ kind: 'wall', edge: edgeOf(wall) });
  for (const pillar of setup.pillars ?? []) if (isInside(rect, pillar)) found.push({ kind: 'pillar', pillar });
  for (const door of setup.diagonalDoors ?? []) if (isInside(rect, door)) found.push({ kind: 'diagonal-door', tile: { x: door.x, y: door.y } });
  for (const wall of setup.diagonalWalls ?? []) if (isInside(rect, wall)) found.push({ kind: 'diagonal-wall', tile: { x: wall.x, y: wall.y } });
  for (const obstacle of setup.blockedTiles) if (isInside(rect, obstacle)) found.push({ kind: 'obstacle', tile: { x: obstacle.x, y: obstacle.y } });
  return found;
}

export function selectableExists(setup: SimulationSetup, item: Selectable): boolean {
  switch (item.kind) {
    case 'npc':
    case 'spawn':
      return item.index < setup.npcs.length;
    case 'player':
      return item.index < setup.players.length;
    case 'obstacle':
      return setup.blockedTiles.some((obstacle) => sameTile(obstacle, item.tile));
    case 'pillar':
      return (setup.pillars ?? []).some((pillar) => pillar.x === item.pillar.x && pillar.y === item.pillar.y && pillar.corner === item.pillar.corner);
    case 'wall':
      return (setup.walls ?? []).some((wall) => sameEdge(wall, item.edge));
    case 'door':
      return (setup.doors ?? []).some((door) => sameEdge(door, item.edge));
    case 'diagonal-wall':
      return (setup.diagonalWalls ?? []).some((wall) => sameTile(wall, item.tile));
    case 'diagonal-door':
      return (setup.diagonalDoors ?? []).some((door) => sameTile(door, item.tile));
  }
}

export interface MoveResult {
  setup: SimulationSetup;
  item: Selectable;
}

function isFreeTile(setup: SimulationSetup, tile: Tile): boolean {
  return !hasObstacleAt(setup, tile) && !isOccupiedByEntity(setup, tile);
}

function moveEdgePiece(setup: SimulationSetup, item: Selectable & { kind: 'wall' | 'door' }, target: PointerTarget): MoveResult {
  const destination = edgeOf(target.nearestEdge);
  if (sameEdge(destination, item.edge)) return { setup, item };
  const key = item.kind === 'wall' ? 'walls' : 'doors';
  const pieces = setup[key] ?? [];
  const occupied = (setup.walls ?? []).some((wall) => sameEdge(wall, destination)) || (setup.doors ?? []).some((door) => sameEdge(door, destination));
  if (occupied) return { setup, item };
  const moved = pieces.map((piece) => (sameEdge(piece, item.edge) ? { ...standingInNearTile(piece), ...destination } : piece));
  return { setup: { ...setup, [key]: moved }, item: { kind: item.kind, edge: destination } };
}

function moveTilePiece(setup: SimulationSetup, item: Selectable & { kind: 'obstacle' | 'diagonal-wall' | 'diagonal-door' }, tile: Tile): MoveResult {
  if (sameTile(item.tile, tile) || !isFreeTile(setup, tile)) return { setup, item };
  const key = item.kind === 'obstacle' ? 'blockedTiles' : item.kind === 'diagonal-wall' ? 'diagonalWalls' : 'diagonalDoors';
  const pieces: Tile[] = setup[key] ?? [];
  const moved = pieces.map((piece) => (sameTile(piece, item.tile) ? { ...piece, x: tile.x, y: tile.y } : piece));
  return { setup: { ...setup, [key]: moved }, item: { kind: item.kind, tile: { x: tile.x, y: tile.y } } };
}

/** Moves `item` to wherever the pointer is. Returns the setup untouched when the destination is not allowed. */
export function moveSelectable(setup: SimulationSetup, item: Selectable, target: PointerTarget): MoveResult {
  const { tile } = target;
  switch (item.kind) {
    case 'npc':
      return { setup: withNpcStart(setup, item.index, tile), item };
    case 'spawn':
      return { setup: withMovedSpawn(setup, item.index, tile), item };
    case 'player':
      return { setup: withMovedPlayer(setup, item.index, tile), item };
    case 'pillar': {
      const destination: Pillar = { x: tile.x, y: tile.y, corner: target.nearestCorner };
      const destinationKey = canonicalPillar(destination, destination.corner);
      const isSource = (pillar: Pillar) => pillar.x === item.pillar.x && pillar.y === item.pillar.y && pillar.corner === item.pillar.corner;
      const taken = (setup.pillars ?? []).some((pillar) => !isSource(pillar) && sameCorner(canonicalPillar(pillar, pillar.corner), destinationKey));
      if (taken) return { setup, item };
      const moved = (setup.pillars ?? []).map((pillar) => (isSource(pillar) ? destination : pillar));
      return { setup: { ...setup, pillars: moved }, item: { kind: 'pillar', pillar: destination } };
    }
    case 'wall':
    case 'door':
      return moveEdgePiece(setup, item, target);
    case 'obstacle':
    case 'diagonal-wall':
    case 'diagonal-door':
      return moveTilePiece(setup, item, tile);
  }
}

export function deleteSelectables(setup: SimulationSetup, items: ReadonlyArray<Selectable>): SimulationSetup {
  const has = (kind: Selectable['kind'], predicate: (item: Selectable) => boolean) => items.some((item) => item.kind === kind && predicate(item));
  const withoutPieces = <Piece>(pieces: Piece[], kind: Selectable['kind'], matches: (piece: Piece, item: Selectable) => boolean): Piece[] =>
    pieces.filter((piece) => !has(kind, (item) => matches(piece, item)));

  let next: SimulationSetup = {
    ...setup,
    blockedTiles: withoutPieces(setup.blockedTiles, 'obstacle', (piece, item) => item.kind === 'obstacle' && sameTile(piece, item.tile)),
    walls: withoutPieces(setup.walls ?? [], 'wall', (piece, item) => item.kind === 'wall' && sameEdge(piece, item.edge)),
    doors: withoutPieces(setup.doors ?? [], 'door', (piece, item) => item.kind === 'door' && sameEdge(piece, item.edge)),
    pillars: withoutPieces(
      setup.pillars ?? [],
      'pillar',
      (piece, item) => item.kind === 'pillar' && piece.x === item.pillar.x && piece.y === item.pillar.y && piece.corner === item.pillar.corner,
    ),
    diagonalWalls: withoutPieces(setup.diagonalWalls ?? [], 'diagonal-wall', (piece, item) => item.kind === 'diagonal-wall' && sameTile(piece, item.tile)),
    diagonalDoors: withoutPieces(setup.diagonalDoors ?? [], 'diagonal-door', (piece, item) => item.kind === 'diagonal-door' && sameTile(piece, item.tile)),
  };

  const descendingIndices = (kind: 'player' | 'npc') =>
    items.flatMap((item) => (item.kind === kind ? [item.index] : [])).sort((a, b) => b - a);
  for (const index of descendingIndices('player')) next = withoutPlayer(next, index);
  for (const index of descendingIndices('npc')) next = withoutNpc(next, index);
  return next;
}

/** Turns every selected door to its next swing; returns the same setup when no door is selected. */
export function rotateSelectables(setup: SimulationSetup, items: ReadonlyArray<Selectable>): SimulationSetup {
  const edgeDoors = items.flatMap((item) => (item.kind === 'door' ? [item.edge] : []));
  const diagonalDoors = items.flatMap((item) => (item.kind === 'diagonal-door' ? [item.tile] : []));
  if (edgeDoors.length === 0 && diagonalDoors.length === 0) return setup;
  return {
    ...setup,
    doors: (setup.doors ?? []).map((door) => {
      if (!edgeDoors.some((edge) => sameEdge(edge, door))) return door;
      const { hingeAtEnd: removedHinge, swingsHigh: removedSwing, ...rest } = door;
      void removedHinge;
      void removedSwing;
      return { ...rest, ...swingFields(nextDoorSwing(door)) };
    }),
    diagonalDoors: (setup.diagonalDoors ?? []).map((door) =>
      diagonalDoors.some((tile) => sameTile(tile, door)) ? { ...door, swing: nextDiagonalSwing(door.swing) } : door,
    ),
  };
}

export function describeSelectable(item: Selectable): string {
  switch (item.kind) {
    case 'npc':
      return `NPC ${item.index}`;
    case 'spawn':
      return `Spawn of NPC ${item.index}`;
    case 'player':
      return `Player ${item.index}`;
    case 'obstacle':
      return `Obstacle (${item.tile.x}, ${item.tile.y})`;
    case 'pillar':
      return `Pillar (${item.pillar.x}, ${item.pillar.y})`;
    case 'wall':
      return `Wall (${item.edge.x}, ${item.edge.y}) ${item.edge.side}`;
    case 'door':
      return `Door (${item.edge.x}, ${item.edge.y}) ${item.edge.side}`;
    case 'diagonal-wall':
      return `Diagonal wall (${item.tile.x}, ${item.tile.y})`;
    case 'diagonal-door':
      return `Diagonal door (${item.tile.x}, ${item.tile.y})`;
  }
}
