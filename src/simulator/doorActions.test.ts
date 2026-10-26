import { describe, expect, it } from 'vitest';
import { isDiagonalDoorOpen, isDoorOpen, isWalkableTerrain } from './grid';
import type { Door, DoorRef } from './grid';
import { advanceTick, createSimulation } from './simulation';
import type { SimulationSetup, TickEvent } from './simulation';
import type { Tile } from './tile';

const DOOR: DoorRef = { x: 5, y: 5, side: 'north' };

function doorScene(open: boolean, player: Tile, wantsOpen: boolean): SimulationSetup {
  const door: Door = { ...DOOR, open, hingeAtEnd: true, swingsHigh: true };
  const wall = (x: number) => ({ x, y: 5, side: 'north' as const });
  return {
    blockedTiles: [],
    walls: [2, 3, 4, 6, 7, 8].map(wall),
    doors: [door],
    npcs: [{ spawn: { x: 30, y: 30 }, wanderRange: 0 }],
    players: [{ tile: player, speed: 2, actions: [{ tick: 1, type: 'door', door: DOOR, open: wantsOpen }] }],
    rules: { moveChancePerTick: 0, shufflePids: false },
  };
}

function timeline(setup: SimulationSetup, ticks = 5) {
  const state = createSimulation(setup, 1);
  const events: TickEvent[] = [];
  const tiles: Tile[] = [];
  for (let i = 0; i < ticks; i++) {
    events.push(...advanceTick(state));
    tiles.push({ ...state.players[0].tile });
  }
  const toggled = events.find((event) => event.type === 'player-door-toggled');
  return { state, events, tiles, toggleTick: toggled?.tick ?? null };
}

describe('opening a closed door (squares 8-14)', () => {
  it.each([
    ['8, beside the door tile', { x: 4, y: 5 }],
    ['9, on the door tile', { x: 5, y: 5 }],
    ['10, beside the door tile', { x: 6, y: 5 }],
    ['11, across the door', { x: 5, y: 6 }],
  ])('%s opens it the tick after the click without walking', (_label, player) => {
    const { toggleTick, tiles } = timeline(doorScene(false, player, true));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual(player);
  });

  it.each([
    ['12', { x: 4, y: 6 }],
    ['13', { x: 6, y: 6 }],
  ])('%s walks a tile first and opens it a tick later', (_label, player) => {
    const { toggleTick, tiles } = timeline(doorScene(false, player, true));
    expect(tiles[1]).toEqual({ x: 5, y: 6 });
    expect(toggleTick).toBe(3);
  });

  it('14 opens it the tick after the click and only reaches the door tile a tick later', () => {
    const { toggleTick, tiles } = timeline(doorScene(false, { x: 5, y: 4 }, true));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual({ x: 5, y: 4 });
    expect(tiles[2]).toEqual({ x: 5, y: 5 });
  });
});

describe('closing an open door (squares 0-7)', () => {
  it.each([
    ['0', { x: 5, y: 7 }],
    ['1', { x: 5, y: 6 }],
    ['2', { x: 6, y: 6 }],
    ['3', { x: 5, y: 5 }],
  ])('%s closes it the tick after the click without walking', (_label, player) => {
    const { toggleTick, tiles } = timeline(doorScene(true, player, false));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual(player);
  });

  it.each([
    ['4', { x: 4, y: 6 }, { x: 5, y: 6 }],
    ['5', { x: 6, y: 7 }, { x: 5, y: 7 }],
    ['6', { x: 4, y: 5 }, { x: 5, y: 5 }],
    ['7', { x: 6, y: 5 }, { x: 5, y: 5 }],
  ])('%s walks a tile first and closes it a tick later', (_label, player, firstStep) => {
    const { toggleTick, tiles } = timeline(doorScene(true, player, false));
    expect(tiles[1]).toEqual(firstStep);
    expect(toggleTick).toBe(3);
  });
});

describe('what the door does once toggled', () => {
  it('opens the door and moves its wall to the swung edge', () => {
    const { state } = timeline(doorScene(false, { x: 5, y: 5 }, true));
    expect(isDoorOpen(state.grid, DOOR)).toBe(true);
    expect(state.grid.openDoorWallsEast.size).toBe(1);
  });

  it('closes the door again and removes the swung wall', () => {
    const { state } = timeline(doorScene(true, { x: 5, y: 5 }, false));
    expect(isDoorOpen(state.grid, DOOR)).toBe(false);
    expect(state.grid.openDoorWallsEast.size).toBe(0);
  });

  it('reports a door that is already in the wanted state', () => {
    const { events } = timeline(doorScene(false, { x: 5, y: 5 }, false));
    expect(events).toContainEqual(expect.objectContaining({ type: 'player-door-failed', reason: 'already-closed' }));
  });

  it('cancels the autocast, like any other click', () => {
    const setup = doorScene(false, { x: 5, y: 5 }, true);
    setup.players[0].attack = { npcIndex: 0, range: 20, intervalTicks: 5 };
    const { state } = timeline(setup, 3);
    expect(state.players[0].attack).toBeNull();
  });
});

describe('diagonal doors', () => {
  const DIAGONAL: Tile = { x: 5, y: 5 };

  function diagonalScene(open: boolean, player: Tile, wantsOpen: boolean): SimulationSetup {
    return {
      blockedTiles: [],
      diagonalDoors: [{ ...DIAGONAL, orientation: 'backslash', open, swing: 'right' }],
      npcs: [{ spawn: { x: 30, y: 30 }, wanderRange: 0 }],
      players: [{ tile: player, speed: 2, actions: [{ tick: 1, type: 'diagonal-door', tile: DIAGONAL, open: wantsOpen }] }],
      rules: { moveChancePerTick: 0, shufflePids: false },
    };
  }

  it.each([
    ['above', { x: 5, y: 6 }],
    ['below', { x: 5, y: 4 }],
    ['to the left', { x: 4, y: 5 }],
  ])('opens a closed door the tick after the click from the tile %s it', (_where, player) => {
    const { toggleTick, tiles } = timeline(diagonalScene(false, player, true));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual(player);
  });

  it('opens it from the tile it swings into, after stepping off that tile', () => {
    const { toggleTick, tiles } = timeline(diagonalScene(false, { x: 6, y: 5 }, true));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual({ x: 6, y: 6 });
  });

  it('walks a tile first from a diagonal neighbour and toggles a tick later', () => {
    const { toggleTick, tiles } = timeline(diagonalScene(false, { x: 6, y: 6 }, true));
    expect(tiles[1]).toEqual({ x: 5, y: 6 });
    expect(toggleTick).toBe(3);
  });

  it('swings the door into the neighbouring tile when opened', () => {
    const { state } = timeline(diagonalScene(false, { x: 5, y: 6 }, true));
    expect(isDiagonalDoorOpen(state.grid, DIAGONAL)).toBe(true);
    expect(isWalkableTerrain(state.grid, DIAGONAL)).toBe(true);
    expect(isWalkableTerrain(state.grid, { x: 6, y: 5 })).toBe(false);
  });

  it('is used from the tiles around the tile an open door stands in, including its old tile', () => {
    const fromOldTile = timeline(diagonalScene(true, DIAGONAL, false));
    expect(fromOldTile.toggleTick).toBe(2);
    expect(isWalkableTerrain(fromOldTile.state.grid, { x: 6, y: 5 })).toBe(true);
    expect(isWalkableTerrain(fromOldTile.state.grid, DIAGONAL)).toBe(false);

    const fromBeyond = timeline(diagonalScene(true, { x: 7, y: 5 }, false));
    expect(fromBeyond.toggleTick).toBe(2);
  });

  it('closes an open door the tick after the click when the player walks onto its old tile, then steps off diagonally a tick later', () => {
    const { toggleTick, tiles, events } = timeline(diagonalScene(true, { x: 4, y: 5 }, false));
    expect(toggleTick).toBe(2);
    expect(tiles[1]).toEqual(DIAGONAL);
    const moved = (tick: number) => {
      const event = events.find((candidate) => candidate.type === 'player-moved' && candidate.tick === tick);
      return event?.type === 'player-moved' ? event.path : [];
    };
    expect(moved(2)).toEqual([{ x: 4, y: 5 }, DIAGONAL]);
    expect(Math.abs(tiles[2].x - DIAGONAL.x)).toBe(1);
    expect(Math.abs(tiles[2].y - DIAGONAL.y)).toBe(1);
  });

  it('holds back an order given during the door sequence until the sequence has finished', () => {
    const scene = diagonalScene(true, { x: 4, y: 5 }, false);
    const [player] = scene.players;
    const withWalk: SimulationSetup = {
      ...scene,
      players: [{ ...player, actions: [...(player.actions ?? []), { tick: 3, type: 'walk', to: { x: 1, y: 5 } }] }],
    };
    const { events, tiles } = timeline(withWalk, 6);
    const walkStarted = events.find((event) => event.type === 'player-walk-started');
    expect(walkStarted?.tick).toBe(4);
    expect(tiles[1]).toEqual(DIAGONAL);
    expect(tiles[2]).not.toEqual(DIAGONAL);
    expect(tiles[2].x).not.toBe(1);
  });

  it('reports a diagonal door that is already in the wanted state', () => {
    const { events } = timeline(diagonalScene(false, { x: 5, y: 6 }, false));
    expect(events).toContainEqual(expect.objectContaining({ type: 'player-door-failed', reason: 'already-closed' }));
  });
});

describe('stepping off the tile a diagonal door will fill', () => {
  // Coordinates in the tests below are (row, column), like the sketches: the door is at (1, 1) of a 3x3 with diagonal walls at
  // (0, 0) and (2, 2), swinging right into (1, 2).
  const tileAt = (row: number, column: number): Tile => ({ x: column, y: -row });
  const rowColumn = (tile: Tile): [number, number] => [0 - tile.y || 0, tile.x];

  function runScene(open: boolean, player: Tile) {
    const setup: SimulationSetup = {
      blockedTiles: [],
      diagonalWalls: [
        { ...tileAt(0, 0), orientation: 'backslash' },
        { ...tileAt(2, 2), orientation: 'backslash' },
      ],
      diagonalDoors: [{ ...tileAt(1, 1), orientation: 'backslash', open, swing: 'right' }],
      npcs: [{ spawn: { x: 30, y: 30 }, wanderRange: 0 }],
      players: [{ tile: player, speed: 2, actions: [{ tick: 1, type: 'diagonal-door', tile: tileAt(1, 1), open: !open }] }],
      rules: { moveChancePerTick: 0, shufflePids: false },
    };
    return timeline(setup);
  }

  it('moves a player standing where the door will swing up one tile, in the tick the door opens', () => {
    const { tiles, toggleTick, state } = runScene(false, tileAt(1, 2));
    expect(tiles[0]).toEqual(tileAt(1, 2));
    expect(rowColumn(tiles[1])).toEqual([0, 2]);
    expect(toggleTick).toBe(2);
    expect(isDiagonalDoorOpen(state.grid, tileAt(1, 1))).toBe(true);
  });

  it('moves a player standing on the door tile down and left when the door closes onto it', () => {
    const { tiles, toggleTick, state } = runScene(true, tileAt(1, 1));
    expect(tiles[0]).toEqual(tileAt(1, 1));
    expect(rowColumn(tiles[1])).toEqual([2, 0]);
    expect(toggleTick).toBe(2);
    expect(isDiagonalDoorOpen(state.grid, tileAt(1, 1))).toBe(false);
  });

  it('keeps the player’s tile clear of the door in both cases', () => {
    const opened = runScene(false, tileAt(1, 2));
    expect(isWalkableTerrain(opened.state.grid, opened.tiles[1])).toBe(true);
    const closed = runScene(true, tileAt(1, 1));
    expect(isWalkableTerrain(closed.state.grid, closed.tiles[1])).toBe(true);
  });

  it('does not move a player who is merely beside the door', () => {
    const { tiles } = runScene(false, tileAt(0, 1));
    expect(rowColumn(tiles[1])).toEqual([0, 1]);
  });

  describe('for every door that is a rotation of the sketch about the middle tile', () => {
    type RowColumn = [number, number];
    const rotateClockwise = ([row, column]: RowColumn, quarterTurns: number): RowColumn => {
      let result: RowColumn = [row, column];
      for (let turn = 0; turn < quarterTurns; turn++) result = [result[1], 2 - result[0]];
      return result;
    };
    const asTile = ([row, column]: RowColumn): Tile => tileAt(row, column);
    const swingAfter = (quarterTurns: number) => (['right', 'down', 'left', 'up'] as const)[quarterTurns];
    const orientationAfter = (quarterTurns: number) => (quarterTurns % 2 === 0 ? 'backslash' : 'slash') as 'backslash' | 'slash';

    function rotatedScene(quarterTurns: number, open: boolean, start: RowColumn) {
      const orientation = orientationAfter(quarterTurns);
      const setup: SimulationSetup = {
        blockedTiles: [],
        diagonalWalls: [
          { ...asTile(rotateClockwise([0, 0], quarterTurns)), orientation },
          { ...asTile(rotateClockwise([2, 2], quarterTurns)), orientation },
        ],
        diagonalDoors: [{ ...tileAt(1, 1), orientation, open, swing: swingAfter(quarterTurns) }],
        npcs: [{ spawn: { x: 30, y: 30 }, wanderRange: 0 }],
        players: [{ tile: asTile(rotateClockwise(start, quarterTurns)), speed: 2, actions: [{ tick: 1, type: 'diagonal-door', tile: tileAt(1, 1), open: !open }] }],
        rules: { moveChancePerTick: 0, shufflePids: false },
      };
      return timeline(setup);
    }

    it.each([0, 1, 2, 3])('after %i quarter turns, opening moves the player where the sketch says, turned the same way', (quarterTurns) => {
      const { tiles, toggleTick } = rotatedScene(quarterTurns, false, [1, 2]);
      expect(rowColumn(tiles[1])).toEqual(rotateClockwise([0, 2], quarterTurns));
      expect(toggleTick).toBe(2);
    });

    it.each([0, 1, 2, 3])('after %i quarter turns, closing moves the player where the sketch says, turned the same way', (quarterTurns) => {
      const { tiles, toggleTick } = rotatedScene(quarterTurns, true, [1, 1]);
      expect(rowColumn(tiles[1])).toEqual(rotateClockwise([2, 0], quarterTurns));
      expect(toggleTick).toBe(2);
    });
  });
});

describe('stepping off for doors that are mirror images of the sketch', () => {
  type RowColumn = [number, number];
  const tileAt = (row: number, column: number): Tile => ({ x: column, y: -row });
  const rowColumn = (tile: Tile): RowColumn => [0 - tile.y || 0, tile.x];

  function mirroredScene(open: boolean, start: RowColumn) {
    const [startRow, startColumn] = start;
    const setup: SimulationSetup = {
      blockedTiles: [],
      diagonalWalls: [
        { ...tileAt(0, 0), orientation: 'backslash' },
        { ...tileAt(2, 2), orientation: 'backslash' },
      ],
      diagonalDoors: [{ ...tileAt(1, 1), orientation: 'backslash', open, swing: 'down' }],
      npcs: [{ spawn: { x: 30, y: 30 }, wanderRange: 0 }],
      players: [{ tile: tileAt(startRow, startColumn), speed: 2, actions: [{ tick: 1, type: 'diagonal-door', tile: tileAt(1, 1), open: !open }] }],
      rules: { moveChancePerTick: 0, shufflePids: false },
    };
    return timeline(setup);
  }

  it('mirrors the sketch across the wall line for a door swinging down: opening steps to (2, 0), closing to (0, 2)', () => {
    expect(rowColumn(mirroredScene(false, [2, 1]).tiles[1])).toEqual([2, 0]);
    expect(rowColumn(mirroredScene(true, [1, 1]).tiles[1])).toEqual([0, 2]);
  });
});

