import { DEFAULT_DIAGONAL_SWING, canonicalPillar, diagonalDoorOpenTile, doorOpenEdge } from '../../simulator/grid';
import type { DiagonalDoor, DiagonalOrientation, DiagonalSwing, DiagonalWall, Door, DoorSwing, DoorTarget, Pillar, TileCorner, WallEdge } from '../../simulator/grid';
import { findNpcSequenceError, findSequenceError, sortByTick } from '../../simulator/actionSequence';
import type { NpcAction, PlayerAction } from '../../simulator/actionSequence';
import { MAX_NPCS } from '../../simulator/rules';
import { splashAttackOn } from '../../simulator/simulation';
import type { AttackConfig, NpcSetup, PlayerKind, PlayerSetup, SimulationSetup } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import type { PointerTarget } from './pointerTarget';

export type EditorTool =
  | 'wall'
  | 'diagonal-wall'
  | 'pillar'
  | 'door'
  | 'diagonal-door'
  | 'obstacle'
  | 'npc-add'
  | 'npc-spawn'
  | 'npc-move'
  | 'regular-player'
  | 'splasher'
  | 'blocker'
  | 'target'
  | 'erase';

export interface EditorToolOptions {
  low?: boolean;
  doorSwing?: DoorSwing;
  diagonalSwing?: DiagonalSwing;
  selectedNpc?: number;
}

export function findPlayerIdAt(setup: SimulationSetup, tile: Tile): number | null {
  const index = setup.players.findIndex((player) => sameTile(player.tile, tile));
  return index === -1 ? null : index;
}

/** The door whose closed edge or swung-open edge is `edge`. */
export function findDoorAt(setup: SimulationSetup, edge: WallEdge): Door | undefined {
  return (setup.doors ?? []).find((door) => sameEdge(door, edge) || sameEdge(doorOpenEdge(door), edge));
}

/** The edge door or diagonal door under the pointer, whether it is closed or swung open. */
export function findDoorTargetAt(setup: SimulationSetup, target: PointerTarget): DoorTarget | null {
  if (target.isNearEdge) {
    const door = findDoorAt(setup, target.nearestEdge);
    if (door) return { kind: 'edge', door: { x: door.x, y: door.y, side: door.side } };
  }
  const diagonal = (setup.diagonalDoors ?? []).find(
    (candidate) => sameTile(candidate, target.tile) || sameTile(diagonalDoorOpenTile(candidate), target.tile),
  );
  return diagonal ? { kind: 'diagonal', tile: { x: diagonal.x, y: diagonal.y } } : null;
}

export function isDoorTargetOpen(setup: SimulationSetup, target: DoorTarget): boolean {
  if (target.kind === 'edge') return (setup.doors ?? []).some((door) => sameEdge(door, target.door) && door.open);
  return (setup.diagonalDoors ?? []).some((door) => sameTile(door, target.tile) && door.open);
}

/** Swings the door to the other state; the same setup comes back when there is no such door. */
export function withDoorTargetToggled(setup: SimulationSetup, target: DoorTarget): SimulationSetup {
  if (target.kind === 'edge') {
    const doors = setup.doors ?? [];
    if (!doors.some((door) => sameEdge(door, target.door))) return setup;
    return { ...setup, doors: doors.map((door) => (sameEdge(door, target.door) ? { ...door, open: !door.open } : door)) };
  }
  const diagonalDoors = setup.diagonalDoors ?? [];
  if (!diagonalDoors.some((door) => sameTile(door, target.tile))) return setup;
  return { ...setup, diagonalDoors: diagonalDoors.map((door) => (sameTile(door, target.tile) ? { ...door, open: !door.open } : door)) };
}

export function findNpcIndexAt(setup: SimulationSetup, tile: Tile): number | null {
  const index = setup.npcs.findIndex((npc) => sameTile(npc.start ?? npc.spawn, tile));
  return index === -1 ? null : index;
}

export function hasObstacleAt(setup: SimulationSetup, tile: Tile): boolean {
  const isDiagonalWall = (setup.diagonalWalls ?? []).some((wall) => sameTile(wall, tile));
  const isDiagonalDoor = (setup.diagonalDoors ?? []).some((door) => sameTile(door, tile));
  return isDiagonalWall || isDiagonalDoor || setup.blockedTiles.some((obstacle) => sameTile(obstacle, tile));
}

export function isOccupiedByEntity(setup: SimulationSetup, tile: Tile): boolean {
  return findNpcIndexAt(setup, tile) !== null || findPlayerIdAt(setup, tile) !== null;
}

export function sameEdge(a: WallEdge, b: WallEdge): boolean {
  return a.x === b.x && a.y === b.y && a.side === b.side;
}

function withPlayer(setup: SimulationSetup, tile: Tile, kind: PlayerKind, attack?: AttackConfig): SimulationSetup {
  const alreadyThere = setup.players.some(
    (player) =>
      sameTile(player.tile, tile) && (player.kind ?? 'regular') === kind && Boolean(player.attack) === Boolean(attack),
  );
  if (alreadyThere || hasObstacleAt(setup, tile) || findNpcIndexAt(setup, tile) !== null) return setup;
  return { ...setup, players: [...setup.players, { tile, kind, ...(attack ? { attack } : {}) }] };
}

export function withWalls(setup: SimulationSetup, edges: WallEdge[], low = false): SimulationSetup {
  const walls = setup.walls ?? [];
  const doors = setup.doors ?? [];
  const fresh = edges
    .filter((edge) => !doors.some((door) => sameEdge(door, edge)))
    .map((edge): WallEdge => ({ x: edge.x, y: edge.y, side: edge.side, ...(low ? { low: true } : {}), ...(edge.farSide ? { farSide: true } : {}) }));
  const changesSomething = fresh.some((edge) => {
    const existing = walls.find((wall) => sameEdge(wall, edge));
    return !existing || Boolean(existing.low) !== Boolean(edge.low) || Boolean(existing.farSide) !== Boolean(edge.farSide);
  });
  if (!changesSomething) return setup;
  return { ...setup, walls: [...walls.filter((wall) => !fresh.some((edge) => sameEdge(edge, wall))), ...fresh] };
}

export function swingFields({ hingeAtEnd, swingsHigh }: DoorSwing): DoorSwing {
  return { ...(hingeAtEnd ? { hingeAtEnd: true } : {}), ...(swingsHigh ? { swingsHigh: true } : {}) };
}

const DOOR_SWING_CYCLE: ReadonlyArray<Required<DoorSwing>> = [
  { hingeAtEnd: false, swingsHigh: false },
  { hingeAtEnd: false, swingsHigh: true },
  { hingeAtEnd: true, swingsHigh: true },
  { hingeAtEnd: true, swingsHigh: false },
];

/** Turns an edge door a quarter turn: the next of its four hinge and swing combinations. */
export function nextDoorSwing({ hingeAtEnd = false, swingsHigh = false }: DoorSwing): Required<DoorSwing> {
  const index = DOOR_SWING_CYCLE.findIndex((entry) => entry.hingeAtEnd === hingeAtEnd && entry.swingsHigh === swingsHigh);
  return DOOR_SWING_CYCLE[(index + 1) % DOOR_SWING_CYCLE.length];
}

export const DIAGONAL_SWING_CYCLE: ReadonlyArray<DiagonalSwing> = ['down', 'left', 'up', 'right'];

export function nextDiagonalSwing(swing: DiagonalSwing = DEFAULT_DIAGONAL_SWING): DiagonalSwing {
  return DIAGONAL_SWING_CYCLE[(DIAGONAL_SWING_CYCLE.indexOf(swing) + 1) % DIAGONAL_SWING_CYCLE.length];
}

export function withDoors(setup: SimulationSetup, edges: WallEdge[], swing: DoorSwing = {}): SimulationSetup {
  const walls = setup.walls ?? [];
  const doors = setup.doors ?? [];
  const fresh = edges
    .filter((edge) => !walls.some((wall) => sameEdge(wall, edge)) && !doors.some((door) => sameEdge(door, edge)))
    .map((edge): Door => ({ x: edge.x, y: edge.y, side: edge.side, open: false, ...swingFields(swing), ...(edge.farSide ? { farSide: true } : {}) }));
  return fresh.length === 0 ? setup : { ...setup, doors: [...doors, ...fresh] };
}

function withDoor(setup: SimulationSetup, edge: WallEdge, swing: DoorSwing): SimulationSetup {
  if ((setup.walls ?? []).some((wall) => sameEdge(wall, edge))) return setup;
  const doors = setup.doors ?? [];
  const existing = doors.find((door) => sameEdge(door, edge));
  if (existing) {
    return { ...setup, doors: doors.map((door) => (door === existing ? { ...door, open: !door.open } : door)) };
  }
  return { ...setup, doors: [...doors, { ...edge, open: false, ...swingFields(swing) }] };
}

function isFreeForDiagonal(setup: SimulationSetup, tile: Tile): boolean {
  return !hasObstacleAt(setup, tile) && !isOccupiedByEntity(setup, tile);
}

function withDiagonalWall(setup: SimulationSetup, tile: Tile, orientation: DiagonalOrientation, low: boolean): SimulationSetup {
  const diagonalWalls = setup.diagonalWalls ?? [];
  const existing = diagonalWalls.find((wall) => sameTile(wall, tile));
  if (existing?.orientation === orientation && Boolean(existing.low) === low) return setup;
  if (!existing && !isFreeForDiagonal(setup, tile)) return setup;
  const others = diagonalWalls.filter((wall) => wall !== existing);
  return { ...setup, diagonalWalls: [...others, { x: tile.x, y: tile.y, orientation, ...(low ? { low: true } : {}) }] };
}

export function withDiagonalWalls(setup: SimulationSetup, walls: DiagonalWall[], low = false): SimulationSetup {
  return walls.reduce((current, wall) => withDiagonalWall(current, wall, wall.orientation, low), setup);
}

/** Whether two pillars occupy the same physical corner point, however each one's tile/corner happens to be stored. */
function samePillarCorner(a: Pillar, b: Pillar): boolean {
  const keyA = canonicalPillar(a, a.corner);
  const keyB = canonicalPillar(b, b.corner);
  return keyA.x === keyB.x && keyA.y === keyB.y && keyA.corner === keyB.corner;
}

export function withPillar(setup: SimulationSetup, tile: Tile, corner: TileCorner): SimulationSetup {
  const pillar: Pillar = { x: tile.x, y: tile.y, corner };
  const pillars = setup.pillars ?? [];
  if (pillars.some((existing) => samePillarCorner(existing, pillar))) return setup;
  return { ...setup, pillars: [...pillars, pillar] };
}

export function withoutPillar(setup: SimulationSetup, tile: Tile, corner: TileCorner): SimulationSetup {
  const pillar: Pillar = { x: tile.x, y: tile.y, corner };
  const pillars = setup.pillars ?? [];
  const remaining = pillars.filter((existing) => !samePillarCorner(existing, pillar));
  return remaining.length === pillars.length ? setup : { ...setup, pillars: remaining };
}

function withDiagonalDoor(
  setup: SimulationSetup,
  tile: Tile,
  orientation: DiagonalOrientation,
  swing: DiagonalSwing = DEFAULT_DIAGONAL_SWING,
): SimulationSetup {
  const diagonalDoors = setup.diagonalDoors ?? [];
  const existing = diagonalDoors.find((door) => sameTile(door, tile));
  if (existing) {
    return { ...setup, diagonalDoors: diagonalDoors.map((door) => (door === existing ? { ...door, open: !door.open } : door)) };
  }
  if (!isFreeForDiagonal(setup, tile)) return setup;
  return { ...setup, diagonalDoors: [...diagonalDoors, { x: tile.x, y: tile.y, orientation, open: false, ...(swing === DEFAULT_DIAGONAL_SWING ? {} : { swing }) }] };
}

export function withDiagonalDoors(setup: SimulationSetup, doors: DiagonalDoor[]): SimulationSetup {
  return doors.reduce((current, door) => {
    const alreadyThere = (current.diagonalDoors ?? []).some((existing) => sameTile(existing, door));
    return alreadyThere ? current : withDiagonalDoor(current, door, door.orientation, door.swing);
  }, setup);
}

export function withNpcStart(setup: SimulationSetup, npcIndex: number, tile: Tile): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc || hasObstacleAt(setup, tile) || isOccupiedByEntity(setup, tile)) return setup;
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? { ...existing, start: tile } : existing)) };
}

function withoutNpcReferences(actions: PlayerAction[], npcIndex: number): PlayerAction[] {
  return actions.flatMap((action): PlayerAction[] => {
    if (!('npcIndex' in action) || action.npcIndex < npcIndex) return [action];
    return action.npcIndex === npcIndex ? [] : [{ ...action, npcIndex: action.npcIndex - 1 }];
  });
}

function withoutNpcTarget(player: PlayerSetup, npcIndex: number): PlayerSetup {
  const { attack, actions, ...rest } = player;
  const remainingAttack = !attack || attack.npcIndex < npcIndex ? attack : attack.npcIndex === npcIndex ? undefined : { ...attack, npcIndex: attack.npcIndex - 1 };
  const remainingActions = actions && withoutNpcReferences(actions, npcIndex);
  return {
    ...rest,
    ...(remainingAttack ? { attack: remainingAttack } : {}),
    ...(remainingActions?.length ? { actions: remainingActions } : {}),
  };
}

export function withNpcTarget(setup: SimulationSetup, npcIndex: number, playerIndex: number | null): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc || (playerIndex !== null && !setup.players[playerIndex])) return setup;
  const { targetPlayerId: removed, ...rest } = npc;
  void removed;
  const updated = playerIndex === null ? rest : { ...rest, targetPlayerId: playerIndex };
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? updated : existing)) };
}

/** Players are referenced by position, so removing one drops the targets on it and shifts the ones after it. */
function withPlayersRemoved(npcs: NpcSetup[], remainingPlayerIndices: number[]): NpcSetup[] {
  return npcs.map((npc) => {
    if (npc.targetPlayerId === undefined) return npc;
    const { targetPlayerId, ...rest } = npc;
    const shifted = remainingPlayerIndices.indexOf(targetPlayerId);
    return shifted === -1 ? rest : { ...rest, targetPlayerId: shifted };
  });
}

export function withMovedPlayer(setup: SimulationSetup, playerIndex: number, tile: Tile): SimulationSetup {
  const player = setup.players[playerIndex];
  if (!player || sameTile(player.tile, tile) || hasObstacleAt(setup, tile) || findNpcIndexAt(setup, tile) !== null) return setup;
  return { ...setup, players: setup.players.map((existing, index) => (index === playerIndex ? { ...existing, tile } : existing)) };
}

export function withoutPlayer(setup: SimulationSetup, playerIndex: number): SimulationSetup {
  if (!setup.players[playerIndex]) return setup;
  const remainingPlayerIndices = setup.players.flatMap((_, index) => (index === playerIndex ? [] : [index]));
  return {
    ...setup,
    players: remainingPlayerIndices.map((index) => setup.players[index]),
    npcs: withPlayersRemoved(setup.npcs, remainingPlayerIndices),
  };
}

export function withPlayerAttack(setup: SimulationSetup, playerIndex: number, npcIndex: number): SimulationSetup {
  const player = setup.players[playerIndex];
  if (!player || player.kind === 'blocker' || !setup.npcs[npcIndex] || player.attack?.npcIndex === npcIndex) return setup;
  return { ...setup, players: setup.players.map((existing, index) => (index === playerIndex ? { ...existing, attack: splashAttackOn(npcIndex) } : existing)) };
}

export function withoutNpc(setup: SimulationSetup, npcIndex: number): SimulationSetup {
  if (setup.npcs.length <= 1 || !setup.npcs[npcIndex]) return setup;
  const players = setup.players.map((player) => withoutNpcTarget(player, npcIndex));
  return { ...setup, npcs: setup.npcs.filter((_, index) => index !== npcIndex), players };
}

function sequenceErrorFor(setup: SimulationSetup, playerIndex: number, actions: PlayerAction[]): string | null {
  const player = setup.players[playerIndex];
  if (!player) return 'That player no longer exists.';
  if (player.kind === 'blocker') return 'Blockers stand still and cannot be sequenced.';
  return findSequenceError(actions, { startsAttacking: Boolean(player.attack), npcSizes: setup.npcs.map((npc) => npc.size ?? 1) });
}

function setPlayerActions(setup: SimulationSetup, playerIndex: number, actions: PlayerAction[]): SimulationSetup {
  const players = setup.players.map((player, index) => {
    if (index !== playerIndex) return player;
    const { actions: removed, ...rest } = player;
    void removed;
    return actions.length > 0 ? { ...rest, actions } : rest;
  });
  return { ...setup, players };
}

export function withSwampbark(setup: SimulationSetup, playerIndex: number, wearing: boolean): SimulationSetup {
  const player = setup.players[playerIndex];
  if (!player || player.kind === 'blocker' || Boolean(player.swampbark) === wearing) return setup;
  const players = setup.players.map((existing, index) => {
    if (index !== playerIndex) return existing;
    const { swampbark: removed, ...rest } = existing;
    void removed;
    return wearing ? { ...rest, swampbark: true } : rest;
  });
  return { ...setup, players };
}

export function withPlayerTrueTile(setup: SimulationSetup, playerIndex: number, shown: boolean): SimulationSetup {
  const player = setup.players[playerIndex];
  if (!player || Boolean(player.showTrueTile) === shown) return setup;
  const players = setup.players.map((existing, index) => {
    if (index !== playerIndex) return existing;
    const { showTrueTile: removed, ...rest } = existing;
    void removed;
    return shown ? { ...rest, showTrueTile: true } : rest;
  });
  return { ...setup, players };
}

export function addActionError(setup: SimulationSetup, playerIndex: number, action: PlayerAction): string | null {
  return sequenceErrorFor(setup, playerIndex, [...(setup.players[playerIndex]?.actions ?? []), action]);
}

export function withPlayerAction(setup: SimulationSetup, playerIndex: number, action: PlayerAction): SimulationSetup {
  if (addActionError(setup, playerIndex, action) !== null) return setup;
  return setPlayerActions(setup, playerIndex, sortByTick([...(setup.players[playerIndex].actions ?? []), action]));
}

export function removeActionError(setup: SimulationSetup, playerIndex: number, action: PlayerAction): string | null {
  const remaining = (setup.players[playerIndex]?.actions ?? []).filter((existing) => existing !== action);
  return sequenceErrorFor(setup, playerIndex, remaining);
}

export function withoutPlayerAction(setup: SimulationSetup, playerIndex: number, action: PlayerAction): SimulationSetup {
  if (removeActionError(setup, playerIndex, action) !== null) return setup;
  return setPlayerActions(
    setup,
    playerIndex,
    (setup.players[playerIndex].actions ?? []).filter((existing) => existing !== action),
  );
}

function setNpcActions(setup: SimulationSetup, npcIndex: number, actions: NpcAction[]): SimulationSetup {
  const npcs = setup.npcs.map((npc, index) => {
    if (index !== npcIndex) return npc;
    const { actions: removed, ...rest } = npc;
    void removed;
    return actions.length > 0 ? { ...rest, actions } : rest;
  });
  return { ...setup, npcs };
}

export function addNpcActionError(setup: SimulationSetup, npcIndex: number, action: NpcAction): string | null {
  const npc = setup.npcs[npcIndex];
  return npc ? findNpcSequenceError([...(npc.actions ?? []), action]) : 'That NPC no longer exists.';
}

export function withNpcAction(setup: SimulationSetup, npcIndex: number, action: NpcAction): SimulationSetup {
  if (addNpcActionError(setup, npcIndex, action) !== null) return setup;
  return setNpcActions(setup, npcIndex, sortByTick([...(setup.npcs[npcIndex].actions ?? []), action]));
}

export type QueuedAction = { setup: SimulationSetup } | { error: string };

/** Adds an action to a player's or NPC's timeline, or says why the timeline refuses it. */
export function withQueuedAction(setup: SimulationSetup, actor: { kind: 'player' | 'npc'; index: number }, action: PlayerAction): QueuedAction {
  if (actor.kind === 'player') {
    const error = addActionError(setup, actor.index, action);
    return error === null ? { setup: withPlayerAction(setup, actor.index, action) } : { error };
  }
  if (action.type !== 'walk') return { error: 'NPCs can only walk.' };
  const error = addNpcActionError(setup, actor.index, action);
  return error === null ? { setup: withNpcAction(setup, actor.index, action) } : { error };
}

export function withoutNpcAction(setup: SimulationSetup, npcIndex: number, action: NpcAction): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc) return setup;
  return setNpcActions(setup, npcIndex, (npc.actions ?? []).filter((existing) => existing !== action));
}

export function withMovedSpawn(setup: SimulationSetup, npcIndex: number, tile: Tile): SimulationSetup {
  const npc = setup.npcs[npcIndex];
  if (!npc || sameTile(npc.spawn, tile) || hasObstacleAt(setup, tile)) return setup;
  const startFollowsSpawn = !npc.start || sameTile(npc.start, npc.spawn);
  if (startFollowsSpawn && isOccupiedByEntity(setup, tile)) return setup;
  const moved = { ...npc, spawn: tile, start: startFollowsSpawn ? tile : npc.start };
  return { ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? moved : existing)) };
}

function withErasedTile(setup: SimulationSetup, tile: Tile): SimulationSetup {
  const npcIndex = findNpcIndexAt(setup, tile);
  const base = npcIndex === null ? setup : withoutNpc(setup, npcIndex);
  const blockedTiles = base.blockedTiles.filter((obstacle) => !sameTile(obstacle, tile));
  const diagonalWalls = (base.diagonalWalls ?? []).filter((wall) => !sameTile(wall, tile));
  const diagonalDoors = (base.diagonalDoors ?? []).filter((door) => !sameTile(door, tile));
  const remainingPlayerIndices = base.players.flatMap((player, index) => (sameTile(player.tile, tile) ? [] : [index]));
  const players = remainingPlayerIndices.map((index) => base.players[index]);
  const unchanged =
    blockedTiles.length === base.blockedTiles.length &&
    diagonalWalls.length === (base.diagonalWalls ?? []).length &&
    diagonalDoors.length === (base.diagonalDoors ?? []).length &&
    players.length === base.players.length;
  const npcs = players.length === base.players.length ? base.npcs : withPlayersRemoved(base.npcs, remainingPlayerIndices);
  return unchanged ? base : { ...base, blockedTiles, diagonalWalls, diagonalDoors, players, npcs };
}

export function applyEditorTool(
  setup: SimulationSetup,
  tool: EditorTool,
  target: PointerTarget,
  { low = false, selectedNpc = 0, doorSwing = {}, diagonalSwing = DEFAULT_DIAGONAL_SWING }: EditorToolOptions = {},
): SimulationSetup {
  const { tile } = target;
  switch (tool) {
    case 'wall':
      return target.isNearEdge
        ? withWalls(setup, [target.nearestEdge], low)
        : withDiagonalWall(setup, tile, target.nearestDiagonal, low);
    case 'diagonal-wall':
      return withDiagonalWall(setup, tile, target.nearestDiagonal, low);
    case 'pillar':
      return withPillar(setup, tile, target.nearestCorner);
    case 'door':
      return target.isNearEdge ? withDoor(setup, target.nearestEdge, doorSwing) : withDiagonalDoor(setup, tile, target.nearestDiagonal, diagonalSwing);
    case 'diagonal-door':
      return withDiagonalDoor(setup, tile, target.nearestDiagonal, diagonalSwing);
    case 'obstacle': {
      const occupied = hasObstacleAt(setup, tile) || isOccupiedByEntity(setup, tile);
      return occupied ? setup : { ...setup, blockedTiles: [...setup.blockedTiles, tile] };
    }
    case 'npc-add': {
      const occupied = hasObstacleAt(setup, tile) || isOccupiedByEntity(setup, tile);
      if (occupied || setup.npcs.length >= MAX_NPCS) return setup;
      return { ...setup, npcs: [...setup.npcs, { spawn: tile, start: tile }] };
    }
    case 'npc-spawn':
      return withMovedSpawn(setup, selectedNpc, tile);
    case 'npc-move':
      return findNpcIndexAt(setup, tile) !== null ? setup : withNpcStart(setup, selectedNpc, tile);
    case 'regular-player':
      return withPlayer(setup, tile, 'regular');
    case 'splasher':
      return withPlayer(setup, tile, 'regular', splashAttackOn(selectedNpc));
    case 'blocker':
      return withPlayer(setup, tile, 'blocker');
    case 'erase': {
      const walls = setup.walls ?? [];
      const doors = setup.doors ?? [];
      const edge = target.nearestEdge;
      if (target.isNearEdge && walls.some((wall) => sameEdge(wall, edge))) {
        return { ...setup, walls: walls.filter((wall) => !sameEdge(wall, edge)) };
      }
      if (target.isNearEdge && doors.some((door) => sameEdge(door, edge))) {
        return { ...setup, doors: doors.filter((door) => !sameEdge(door, edge)) };
      }
      if (target.isNearCorner) {
        const erased = withoutPillar(setup, tile, target.nearestCorner);
        if (erased !== setup) return erased;
      }
      return withErasedTile(setup, tile);
    }
    case 'target':
      return setup;
  }
}
