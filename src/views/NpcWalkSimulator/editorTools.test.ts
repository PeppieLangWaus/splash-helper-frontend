import { describe, expect, it } from 'vitest';
import type { SimulationSetup } from '../../simulator/simulation';
import {
  applyEditorTool,
  findNpcIndexAt,
  withDiagonalDoors,
  withDiagonalWalls,
  withDoors,
  withNpcStart,
  withNpcTarget,
  withPlayerTrueTile,
  withoutNpc,
  withWalls,
  addActionError,
  addNpcActionError,
  withSwampbark,
  findDoorAt,
  findDoorTargetAt,
  withNpcAction,
  withoutNpcAction,
  removeActionError,
  withPlayerAction,
  withoutPlayerAction,
  withPillar,
  withoutPillar,
  isDoorTargetOpen,
  withDoorTargetToggled,
  withQueuedAction,
} from './editorTools';
import type { PointerTarget } from './pointerTarget';

const empty: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 } }], players: [] };

const target = (overrides: Partial<PointerTarget> = {}): PointerTarget => ({
  tile: { x: 4, y: 3 },
  nearestEdge: { x: 4, y: 3, side: 'east' },
  isNearEdge: true,
  nearestDiagonal: 'slash',
  nearestCorner: 'ne',
  isNearCorner: false,
  ...overrides,
});

describe('diagonal walls', () => {
  it('places a diagonal wall with the orientation nearest the pointer', () => {
    const placed = applyEditorTool(empty, 'diagonal-wall', target({ nearestDiagonal: 'backslash' }));
    expect(placed.diagonalWalls).toEqual([{ x: 4, y: 3, orientation: 'backslash' }]);
  });

  it('switches the orientation of an existing diagonal wall instead of adding a second', () => {
    const first = applyEditorTool(empty, 'diagonal-wall', target());
    const flipped = applyEditorTool(first, 'diagonal-wall', target({ nearestDiagonal: 'backslash' }));
    expect(flipped.diagonalWalls).toEqual([{ x: 4, y: 3, orientation: 'backslash' }]);
    expect(applyEditorTool(flipped, 'diagonal-wall', target({ nearestDiagonal: 'backslash' }))).toBe(flipped);
  });

  it('does not place one on the NPC, a player or an obstacle', () => {
    expect(applyEditorTool(empty, 'diagonal-wall', target({ tile: { x: 0, y: 0 } }))).toBe(empty);
    const withPlayer = { ...empty, players: [{ tile: { x: 4, y: 3 } }] };
    expect(applyEditorTool(withPlayer, 'diagonal-wall', target())).toBe(withPlayer);
    const withObstacle = { ...empty, blockedTiles: [{ x: 4, y: 3 }] };
    expect(applyEditorTool(withObstacle, 'diagonal-wall', target())).toBe(withObstacle);
  });

  it('stops obstacles, players and the NPC being placed on a diagonal wall tile', () => {
    const withDiagonal = applyEditorTool(empty, 'diagonal-wall', target());
    expect(applyEditorTool(withDiagonal, 'obstacle', target())).toBe(withDiagonal);
    expect(applyEditorTool(withDiagonal, 'regular-player', target())).toBe(withDiagonal);
    expect(applyEditorTool(withDiagonal, 'npc-spawn', target())).toBe(withDiagonal);
  });

  it('erases a diagonal wall from its tile', () => {
    const withDiagonal = applyEditorTool(empty, 'diagonal-wall', target());
    const erased = applyEditorTool(withDiagonal, 'erase', target({ isNearEdge: false }));
    expect(erased.diagonalWalls).toEqual([]);
  });
});

describe('doors', () => {
  it('places a closed door on the nearest edge', () => {
    expect(applyEditorTool(empty, 'door', target()).doors).toEqual([{ x: 4, y: 3, side: 'east', open: false }]);
  });

  it('toggles an existing door open and closed', () => {
    const closed = applyEditorTool(empty, 'door', target());
    const open = applyEditorTool(closed, 'door', target());
    expect(open.doors).toEqual([{ x: 4, y: 3, side: 'east', open: true }]);
    expect(applyEditorTool(open, 'door', target()).doors).toEqual([{ x: 4, y: 3, side: 'east', open: false }]);
  });

  it('will not put a door on a wall, or a wall on a door', () => {
    const walled = withWalls(empty, [{ x: 4, y: 3, side: 'east' }]);
    expect(applyEditorTool(walled, 'door', target())).toBe(walled);

    const doored = applyEditorTool(empty, 'door', target());
    expect(withWalls(doored, [{ x: 4, y: 3, side: 'east' }])).toBe(doored);
  });

  it('moves a wall to the other tile of its edge when it is placed again from that side', () => {
    const walled = withWalls({ blockedTiles: [], npcs: [], players: [] }, [{ x: 4, y: 3, side: 'east' }]);
    const flipped = withWalls(walled, [{ x: 4, y: 3, side: 'east', farSide: true }]);
    expect(flipped.walls).toEqual([{ x: 4, y: 3, side: 'east', farSide: true }]);
    expect(withWalls(flipped, [{ x: 4, y: 3, side: 'east', farSide: true }])).toBe(flipped);
  });

  it('erases a door when the pointer is near its edge', () => {
    const doored = applyEditorTool(empty, 'door', target());
    expect(applyEditorTool(doored, 'erase', target()).doors).toEqual([]);
    expect(applyEditorTool(doored, 'erase', target({ isNearEdge: false }))).toBe(doored);
  });
});

describe('diagonal doors', () => {
  it('places a closed diagonal door with the nearest orientation', () => {
    const placed = applyEditorTool(empty, 'diagonal-door', target({ nearestDiagonal: 'backslash' }));
    expect(placed.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'backslash', open: false }]);
  });

  it('toggles an existing diagonal door open and closed', () => {
    const closed = applyEditorTool(empty, 'diagonal-door', target());
    const open = applyEditorTool(closed, 'diagonal-door', target());
    expect(open.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'slash', open: true }]);
    expect(applyEditorTool(open, 'diagonal-door', target()).diagonalDoors).toEqual([
      { x: 4, y: 3, orientation: 'slash', open: false },
    ]);
  });

  it('does not share a tile with a diagonal wall, an obstacle, a player or the NPC', () => {
    const withWall = applyEditorTool(empty, 'diagonal-wall', target());
    expect(applyEditorTool(withWall, 'diagonal-door', target())).toBe(withWall);
    const withObstacle = { ...empty, blockedTiles: [{ x: 4, y: 3 }] };
    expect(applyEditorTool(withObstacle, 'diagonal-door', target())).toBe(withObstacle);
    const withPlayer = { ...empty, players: [{ tile: { x: 4, y: 3 } }] };
    expect(applyEditorTool(withPlayer, 'diagonal-door', target())).toBe(withPlayer);
    expect(applyEditorTool(empty, 'diagonal-door', target({ tile: { x: 0, y: 0 } }))).toBe(empty);
  });

  it('keeps other things off a diagonal door tile and erases it from the tile', () => {
    const doored = applyEditorTool(empty, 'diagonal-door', target());
    expect(applyEditorTool(doored, 'diagonal-wall', target())).toBe(doored);
    expect(applyEditorTool(doored, 'obstacle', target())).toBe(doored);
    expect(applyEditorTool(doored, 'erase', target({ isNearEdge: false })).diagonalDoors).toEqual([]);
  });
});

describe('low barriers', () => {
  it('places a low wall edge when asked to', () => {
    expect(applyEditorTool(empty, 'wall', target(), { low: true }).walls).toEqual([{ x: 4, y: 3, side: 'east', low: true }]);
    expect(applyEditorTool(empty, 'wall', target()).walls).toEqual([{ x: 4, y: 3, side: 'east' }]);
  });

  it('turns an existing wall edge into the other height instead of adding a second', () => {
    const full = applyEditorTool(empty, 'wall', target());
    const low = applyEditorTool(full, 'wall', target(), { low: true });
    expect(low.walls).toEqual([{ x: 4, y: 3, side: 'east', low: true }]);
    expect(applyEditorTool(low, 'wall', target(), { low: true })).toBe(low);
    expect(applyEditorTool(low, 'wall', target()).walls).toEqual([{ x: 4, y: 3, side: 'east' }]);
  });

  it('draws a straight run of low edges', () => {
    const edges = [{ x: 1, y: 2, side: 'north' as const }, { x: 2, y: 2, side: 'north' as const }];
    expect(withWalls(empty, edges, true).walls).toEqual(edges.map((edge) => ({ ...edge, low: true })));
  });

  it('places and re-heights a diagonal barrier', () => {
    const full = applyEditorTool(empty, 'diagonal-wall', target());
    expect(full.diagonalWalls).toEqual([{ x: 4, y: 3, orientation: 'slash' }]);
    const low = applyEditorTool(full, 'diagonal-wall', target(), { low: true });
    expect(low.diagonalWalls).toEqual([{ x: 4, y: 3, orientation: 'slash', low: true }]);
    expect(applyEditorTool(low, 'diagonal-wall', target(), { low: true })).toBe(low);
  });

  it('erases a low wall edge like any other', () => {
    const low = applyEditorTool(empty, 'wall', target(), { low: true });
    expect(applyEditorTool(low, 'erase', target()).walls).toEqual([]);
  });
});

describe('combined brushes', () => {
  it('puts a straight wall on the nearest edge when the pointer is near an edge', () => {
    expect(applyEditorTool(empty, 'wall', target()).walls).toEqual([{ x: 4, y: 3, side: 'east' }]);
    expect(applyEditorTool(empty, 'wall', target()).diagonalWalls).toBeUndefined();
  });

  it('puts a diagonal wall in the tile when the pointer is in the middle of it', () => {
    const placed = applyEditorTool(empty, 'wall', target({ isNearEdge: false, nearestDiagonal: 'backslash' }));
    expect(placed.diagonalWalls).toEqual([{ x: 4, y: 3, orientation: 'backslash' }]);
    expect(placed.walls).toBeUndefined();
  });

  it('does the same for doors, toggling an existing one on click', () => {
    const edgeDoor = applyEditorTool(empty, 'door', target());
    expect(edgeDoor.doors).toEqual([{ x: 4, y: 3, side: 'east', open: false }]);
    const diagonalDoor = applyEditorTool(empty, 'door', target({ isNearEdge: false }));
    expect(diagonalDoor.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'slash', open: false }]);
    expect(applyEditorTool(diagonalDoor, 'door', target({ isNearEdge: false })).diagonalDoors![0].open).toBe(true);
  });

  it('draws whole runs of walls and doors without toggling the ones already there', () => {
    const edges = [{ x: 1, y: 2, side: 'north' as const }, { x: 2, y: 2, side: 'north' as const }];
    const doored = withDoors(empty, edges);
    expect(doored.doors).toHaveLength(2);
    expect(withDoors(doored, edges)).toBe(doored);

    const diagonals = [{ x: 5, y: 5, orientation: 'slash' as const }, { x: 6, y: 6, orientation: 'slash' as const }];
    const walled = withDiagonalWalls(empty, diagonals, true);
    expect(walled.diagonalWalls).toEqual(diagonals.map((tile) => ({ ...tile, low: true })));
    const diagonalDoors = withDiagonalDoors(empty, diagonals.map((tile) => ({ ...tile, open: false })));
    expect(diagonalDoors.diagonalDoors).toHaveLength(2);
    expect(withDiagonalDoors(diagonalDoors, diagonals.map((tile) => ({ ...tile, open: false })))).toBe(diagonalDoors);
  });
});

describe('several NPCs', () => {
  it('adds an NPC at the clicked tile with its start on its spawn', () => {
    const added = applyEditorTool(empty, 'npc-add', target());
    expect(added.npcs).toHaveLength(2);
    expect(added.npcs[1]).toEqual({ spawn: { x: 4, y: 3 }, start: { x: 4, y: 3 } });
  });

  it('will not add an NPC on top of something', () => {
    expect(applyEditorTool(empty, 'npc-add', target({ tile: { x: 0, y: 0 } }))).toBe(empty);
    const withObstacle = { ...empty, blockedTiles: [{ x: 4, y: 3 }] };
    expect(applyEditorTool(withObstacle, 'npc-add', target())).toBe(withObstacle);
  });

  it('stops adding NPCs at the limit', () => {
    const full = { ...empty, npcs: Array.from({ length: 20 }, (_, index) => ({ spawn: { x: index * 3, y: 50 } })) };
    expect(applyEditorTool(full, 'npc-add', target())).toBe(full);
  });

  it('moves the spawn of the selected NPC only, and its start follows when they were together', () => {
    const two = applyEditorTool(empty, 'npc-add', target());
    const moved = applyEditorTool(two, 'npc-spawn', target({ tile: { x: 9, y: 9 } }), { selectedNpc: 1 });
    expect(moved.npcs[0].spawn).toEqual({ x: 0, y: 0 });
    expect(moved.npcs[1]).toEqual({ spawn: { x: 9, y: 9 }, start: { x: 9, y: 9 } });
  });

  it('leaves a separate start where it is when the spawn moves', () => {
    const away = withNpcStart(empty, 0, { x: 3, y: 3 });
    const moved = applyEditorTool(away, 'npc-spawn', target({ tile: { x: 8, y: 8 } }));
    expect(moved.npcs[0]).toEqual({ spawn: { x: 8, y: 8 }, start: { x: 3, y: 3 } });
  });

  it('moves where an NPC starts without moving its spawn', () => {
    const moved = applyEditorTool(empty, 'npc-move', target({ tile: { x: 6, y: 2 } }));
    expect(moved.npcs[0].spawn).toEqual({ x: 0, y: 0 });
    expect(moved.npcs[0].start).toEqual({ x: 6, y: 2 });
    expect(findNpcIndexAt(moved, { x: 6, y: 2 })).toBe(0);
    expect(findNpcIndexAt(moved, { x: 0, y: 0 })).toBeNull();
  });

  it('will not start an NPC on a player, an obstacle or another NPC', () => {
    const crowded: SimulationSetup = {
      blockedTiles: [{ x: 5, y: 5 }],
      npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 7, y: 7 } }],
      players: [{ tile: { x: 3, y: 3 } }],
    };
    expect(withNpcStart(crowded, 0, { x: 5, y: 5 })).toBe(crowded);
    expect(withNpcStart(crowded, 0, { x: 3, y: 3 })).toBe(crowded);
    expect(withNpcStart(crowded, 0, { x: 7, y: 7 })).toBe(crowded);
  });

  it('points a splasher at the selected NPC', () => {
    const placed = applyEditorTool(applyEditorTool(empty, 'npc-add', target()), 'splasher', target({ tile: { x: 10, y: 10 } }), {
      selectedNpc: 1,
    });
    expect(placed.players[0].attack).toEqual({ npcIndex: 1, range: 10, intervalTicks: 5 });
  });

  it('removes an NPC, dropping or re-pointing the splashers that targeted it', () => {
    const three: SimulationSetup = {
      blockedTiles: [],
      npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 10, y: 0 } }, { spawn: { x: 20, y: 0 } }],
      players: [
        { tile: { x: 0, y: 5 }, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } },
        { tile: { x: 10, y: 5 }, attack: { npcIndex: 1, range: 10, intervalTicks: 5 } },
        { tile: { x: 20, y: 5 }, attack: { npcIndex: 2, range: 10, intervalTicks: 5 } },
      ],
    };
    const removed = withoutNpc(three, 1);
    expect(removed.npcs.map((npc) => npc.spawn.x)).toEqual([0, 20]);
    expect(removed.players[0].attack?.npcIndex).toBe(0);
    expect(removed.players[1].attack).toBeUndefined();
    expect(removed.players[2].attack?.npcIndex).toBe(1);
  });

  it('never removes the last NPC', () => {
    expect(withoutNpc(empty, 0)).toBe(empty);
    expect(applyEditorTool(empty, 'erase', target({ tile: { x: 0, y: 0 }, isNearEdge: false }))).toBe(empty);
  });

  it('erases an NPC from its tile when there is more than one', () => {
    const two = applyEditorTool(empty, 'npc-add', target());
    const erased = applyEditorTool(two, 'erase', target({ isNearEdge: false }));
    expect(erased.npcs).toHaveLength(1);
  });
});

describe('player action sequences', () => {
  const twoNpcs: SimulationSetup = {
    ...empty,
    npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 9, y: 0 } }],
    players: [{ tile: { x: 3, y: 3 } }, { tile: { x: 5, y: 5 }, kind: 'blocker' }],
  };

  it('keeps a player’s actions sorted by tick', () => {
    const later = withPlayerAction(twoNpcs, 0, { tick: 9, type: 'walk', to: { x: 1, y: 1 } });
    const sorted = withPlayerAction(later, 0, { tick: 2, type: 'attack', npcIndex: 0 });
    expect(sorted.players[0].actions?.map((action) => action.tick)).toEqual([2, 9]);
  });

  it('refuses an attack while the player is already attacking', () => {
    const attacking = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'attack', npcIndex: 0 });
    const second = { tick: 6, type: 'attack', npcIndex: 1 } as const;
    expect(addActionError(attacking, 0, second)).toMatch(/already attacking/);
    expect(withPlayerAction(attacking, 0, second)).toBe(attacking);
  });

  it('allows a second attack once a walk has cancelled the first', () => {
    const attacking = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'attack', npcIndex: 0 });
    const walking = withPlayerAction(attacking, 0, { tick: 5, type: 'walk', to: { x: 7, y: 7 } });
    const again = withPlayerAction(walking, 0, { tick: 8, type: 'attack', npcIndex: 1 });
    expect(again.players[0].actions).toHaveLength(3);
  });

  it('refuses to remove the walk that separates two attacks', () => {
    let setup = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'attack', npcIndex: 0 });
    setup = withPlayerAction(setup, 0, { tick: 5, type: 'walk', to: { x: 7, y: 7 } });
    setup = withPlayerAction(setup, 0, { tick: 8, type: 'attack', npcIndex: 1 });
    const separatingWalk = setup.players[0].actions![1];

    expect(removeActionError(setup, 0, separatingWalk)).not.toBeNull();
    expect(withoutPlayerAction(setup, 0, separatingWalk)).toBe(setup);
  });

  it('drops the actions property when the last action is removed', () => {
    const one = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'walk', to: { x: 7, y: 7 } });
    expect(withoutPlayerAction(one, 0, one.players[0].actions![0]).players[0]).not.toHaveProperty('actions');
  });

  it('does not sequence blockers', () => {
    expect(addActionError(twoNpcs, 1, { tick: 1, type: 'walk', to: { x: 0, y: 0 } })).toMatch(/Blockers/);
  });

  it('keeps a shove out of the five ticks after a shove, and drops it with its NPC', () => {
    let setup = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'shove', npcIndex: 1 });
    expect(addActionError(setup, 0, { tick: 5, type: 'attack', npcIndex: 0 })).toMatch(/performing a shove/);
    setup = withPlayerAction(setup, 0, { tick: 9, type: 'shove', npcIndex: 0 });
    expect(withoutNpc(setup, 1).players[0].actions).toEqual([{ tick: 9, type: 'shove', npcIndex: 0 }]);
  });

  it('retargets or drops attack actions when an NPC is removed', () => {
    let setup = withPlayerAction(twoNpcs, 0, { tick: 2, type: 'attack', npcIndex: 1 });
    setup = withPlayerAction(setup, 0, { tick: 4, type: 'walk', to: { x: 1, y: 1 } });
    setup = withPlayerAction(setup, 0, { tick: 6, type: 'attack', npcIndex: 0 });

    expect(withoutNpc(setup, 0).players[0].actions).toEqual([
      { tick: 2, type: 'attack', npcIndex: 0 },
      { tick: 4, type: 'walk', to: { x: 1, y: 1 } },
    ]);
  });
});

describe('player true tile', () => {
  const withPlayers: SimulationSetup = { ...empty, players: [{ tile: { x: 3, y: 3 } }, { tile: { x: 5, y: 5 }, kind: 'blocker' }] };

  it('turns on and off for any player, leaving the others alone', () => {
    const on = withPlayerTrueTile(withPlayers, 1, true);
    expect(on.players[1].showTrueTile).toBe(true);
    expect(on.players[0]).toBe(withPlayers.players[0]);
    expect(withPlayerTrueTile(on, 1, false).players[1]).not.toHaveProperty('showTrueTile');
  });

  it('returns the same setup when nothing changes', () => {
    expect(withPlayerTrueTile(withPlayers, 0, false)).toBe(withPlayers);
    expect(withPlayerTrueTile(withPlayers, 9, true)).toBe(withPlayers);
  });
});

describe('swampbark', () => {
  const withPlayers: SimulationSetup = { ...empty, players: [{ tile: { x: 3, y: 3 } }, { tile: { x: 5, y: 5 }, kind: 'blocker' }] };

  it('toggles on and off for a regular player', () => {
    const on = withSwampbark(withPlayers, 0, true);
    expect(on.players[0].swampbark).toBe(true);
    expect(withSwampbark(on, 0, true)).toBe(on);
    expect(withSwampbark(on, 0, false).players[0]).not.toHaveProperty('swampbark');
  });

  it('does not apply to blockers', () => {
    expect(withSwampbark(withPlayers, 1, true)).toBe(withPlayers);
  });
});

describe('queuing an action', () => {
  const withPlayer: SimulationSetup = { ...empty, players: [{ tile: { x: 1, y: 1 } }] };

  it('adds a player action to that player’s timeline', () => {
    const queued = withQueuedAction(withPlayer, { kind: 'player', index: 0 }, { tick: 3, type: 'attack', npcIndex: 0 });
    expect('setup' in queued && queued.setup.players[0].actions).toEqual([{ tick: 3, type: 'attack', npcIndex: 0 }]);
  });

  it('adds an NPC walk to that NPC’s timeline', () => {
    const queued = withQueuedAction(empty, { kind: 'npc', index: 0 }, { tick: 5, type: 'walk', to: { x: 2, y: 2 } });
    expect('setup' in queued && queued.setup.npcs[0].actions).toEqual([{ tick: 5, type: 'walk', to: { x: 2, y: 2 } }]);
  });

  it('refuses a second action on the same tick', () => {
    const first = withQueuedAction(withPlayer, { kind: 'player', index: 0 }, { tick: 3, type: 'walk', to: { x: 4, y: 4 } });
    if (!('setup' in first)) throw new Error('expected the first walk to queue');
    expect(withQueuedAction(first.setup, { kind: 'player', index: 0 }, { tick: 3, type: 'walk', to: { x: 5, y: 5 } })).toEqual({
      error: 'Only one action fits in tick 3.',
    });
  });

  it('refuses anything but a walk for an NPC', () => {
    expect(withQueuedAction(empty, { kind: 'npc', index: 0 }, { tick: 1, type: 'attack', npcIndex: 0 })).toEqual({ error: 'NPCs can only walk.' });
  });

  it('says so when the actor no longer exists', () => {
    expect(withQueuedAction(empty, { kind: 'player', index: 4 }, { tick: 1, type: 'walk', to: { x: 0, y: 0 } })).toEqual({ error: 'That player no longer exists.' });
  });
});

describe('NPC action sequences', () => {
  it('keeps an NPC’s walks sorted by tick, one per tick', () => {
    const later = withNpcAction(empty, 0, { tick: 9, type: 'walk', to: { x: 3, y: 3 } });
    const sorted = withNpcAction(later, 0, { tick: 2, type: 'walk', to: { x: 1, y: 1 } });
    expect(sorted.npcs[0].actions?.map((action) => action.tick)).toEqual([2, 9]);
    expect(addNpcActionError(sorted, 0, { tick: 9, type: 'walk', to: { x: 5, y: 5 } })).toMatch(/Only one action/);
  });

  it('drops the actions property when the last walk is removed', () => {
    const one = withNpcAction(empty, 0, { tick: 2, type: 'walk', to: { x: 1, y: 1 } });
    expect(withoutNpcAction(one, 0, one.npcs[0].actions![0]).npcs[0]).not.toHaveProperty('actions');
  });
});

describe('door swing', () => {
  it('stores the chosen hinge and swing side, leaving defaults out', () => {
    const swung = applyEditorTool(empty, 'door', target(), { doorSwing: { hingeAtEnd: true, swingsHigh: true } });
    expect(swung.doors).toEqual([{ x: 4, y: 3, side: 'east', open: false, hingeAtEnd: true, swingsHigh: true }]);

    const plain = applyEditorTool(empty, 'door', target());
    expect(plain.doors).toEqual([{ x: 4, y: 3, side: 'east', open: false }]);
  });

  it('gives every edge of a brushed run the chosen swing', () => {
    const run = withDoors(empty, [{ x: 0, y: 0, side: 'north' }, { x: 1, y: 0, side: 'north' }], { swingsHigh: true });
    expect(run.doors?.map((door) => door.swingsHigh)).toEqual([true, true]);
  });

  it('keeps the swing when an existing door is opened or closed', () => {
    const placed = applyEditorTool(empty, 'door', target(), { doorSwing: { hingeAtEnd: true } });
    const opened = applyEditorTool(placed, 'door', target());
    expect(opened.doors).toEqual([{ x: 4, y: 3, side: 'east', open: true, hingeAtEnd: true }]);
  });

  it('places a diagonal door with the chosen swing, leaving the default out', () => {
    const swung = applyEditorTool(empty, 'door', target({ isNearEdge: false }), { diagonalSwing: 'left' });
    expect(swung.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'slash', open: false, swing: 'left' }]);

    const plain = applyEditorTool(empty, 'door', target({ isNearEdge: false }));
    expect(plain.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'slash', open: false }]);
  });

  it('gives every diagonal door in a brushed run the chosen swing', () => {
    const run = withDiagonalDoors(
      empty,
      [
        { x: 5, y: 5, orientation: 'backslash', open: false, swing: 'up' },
        { x: 6, y: 4, orientation: 'backslash', open: false, swing: 'up' },
      ],
    );
    expect(run.diagonalDoors?.map((door) => door.swing)).toEqual(['up', 'up']);
  });

  it('keeps a diagonal door’s swing when it is opened or closed', () => {
    const placed = applyEditorTool(empty, 'door', target({ isNearEdge: false }), { diagonalSwing: 'right' });
    const opened = applyEditorTool(placed, 'door', target({ isNearEdge: false }));
    expect(opened.diagonalDoors).toEqual([{ x: 4, y: 3, orientation: 'slash', open: true, swing: 'right' }]);
  });

  it('finds a door from its closed edge or the edge it swings onto', () => {
    const placed = applyEditorTool(empty, 'door', target(), { doorSwing: { hingeAtEnd: true, swingsHigh: true } });
    expect(findDoorAt(placed, { x: 4, y: 3, side: 'east' })).toBe(placed.doors![0]);
    expect(findDoorAt(placed, { x: 5, y: 3, side: 'north' })).toBe(placed.doors![0]);
    expect(findDoorAt(placed, { x: 9, y: 9, side: 'east' })).toBeUndefined();
  });

  it('picks a diagonal door from its own tile or the tile it swung into', () => {
    const placed = applyEditorTool(empty, 'door', target({ isNearEdge: false }), { diagonalSwing: 'right' });
    expect(findDoorTargetAt(placed, target({ isNearEdge: false }))).toEqual({ kind: 'diagonal', tile: { x: 4, y: 3 } });
    expect(findDoorTargetAt(placed, target({ tile: { x: 5, y: 3 }, isNearEdge: false }))).toEqual({ kind: 'diagonal', tile: { x: 4, y: 3 } });
    expect(findDoorTargetAt(placed, target({ tile: { x: 9, y: 9 }, isNearEdge: false }))).toBeNull();
  });
});

describe('NPC target players', () => {
  const threePlayers: SimulationSetup = {
    blockedTiles: [],
    npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 30, y: 0 } }],
    players: [{ tile: { x: 5, y: 5 } }, { tile: { x: 6, y: 6 } }, { tile: { x: 7, y: 7 } }],
  };

  it('sets and clears the player an NPC targets', () => {
    const targeted = withNpcTarget(threePlayers, 1, 2);
    expect(targeted.npcs[1].targetPlayerId).toBe(2);
    expect(targeted.npcs[0]).toBe(threePlayers.npcs[0]);

    const cleared = withNpcTarget(targeted, 1, null);
    expect(cleared.npcs[1]).toEqual({ spawn: { x: 30, y: 0 } });
    expect('targetPlayerId' in cleared.npcs[1]).toBe(false);
  });

  it('ignores a player or NPC that does not exist', () => {
    expect(withNpcTarget(threePlayers, 0, 3)).toBe(threePlayers);
    expect(withNpcTarget(threePlayers, 5, 0)).toBe(threePlayers);
  });

  it('keeps pointing at the same player when an earlier one is erased', () => {
    const targeted = withNpcTarget(threePlayers, 0, 2);
    const erased = applyEditorTool(targeted, 'erase', target({ tile: { x: 5, y: 5 }, isNearEdge: false }));
    expect(erased.players.map((player) => player.tile.x)).toEqual([6, 7]);
    expect(erased.npcs[0].targetPlayerId).toBe(1);
  });

  it('drops the target when the targeted player is erased', () => {
    const targeted = withNpcTarget(threePlayers, 0, 1);
    const erased = applyEditorTool(targeted, 'erase', target({ tile: { x: 6, y: 6 }, isNearEdge: false }));
    expect(erased.players).toHaveLength(2);
    expect('targetPlayerId' in erased.npcs[0]).toBe(false);
  });
});

describe('pillars', () => {
  it('places a pillar at exactly the tile and corner clicked, for all 4 corners', () => {
    for (const corner of ['ne', 'nw', 'se', 'sw'] as const) {
      const placed = withPillar(empty, { x: 4, y: 3 }, corner);
      expect(placed.pillars).toEqual([{ x: 4, y: 3, corner }]);
    }
  });

  it('refuses a second pillar at the same physical corner, however it is described', () => {
    const placed = withPillar(empty, { x: 4, y: 3 }, 'se');
    // (4,3) 'se' canonicalizes to the same ne/nw-style corner as (5,2) 'nw'
    const again = withPillar(placed, { x: 5, y: 2 }, 'nw');
    expect(again).toBe(placed);
  });

  it('erases the pillar at a corner regardless of which tile/corner placed it', () => {
    const placed = withPillar(empty, { x: 4, y: 3 }, 'ne');
    // (4,3) 'ne' canonicalizes the same as (5,4) 'sw'
    const erased = withoutPillar(placed, { x: 5, y: 4 }, 'sw');
    expect(erased.pillars).toEqual([]);
  });

  it('applyEditorTool stores the pointer target corner directly, not a canonicalized one', () => {
    const placed = applyEditorTool(empty, 'pillar', target({ tile: { x: 4, y: 3 }, nearestCorner: 'sw' }));
    expect(placed.pillars).toEqual([{ x: 4, y: 3, corner: 'sw' }]);
  });
});

describe('door toggling by target', () => {
  const doorSetup: SimulationSetup = {
    blockedTiles: [],
    npcs: [{ spawn: { x: 0, y: 0 } }],
    players: [],
    doors: [{ x: 2, y: 2, side: 'east', open: false }],
    diagonalDoors: [{ x: 5, y: 5, orientation: 'slash', open: true }],
  };

  it('reads and flips an edge door', () => {
    const target = { kind: 'edge' as const, door: { x: 2, y: 2, side: 'east' as const } };
    expect(isDoorTargetOpen(doorSetup, target)).toBe(false);
    const opened = withDoorTargetToggled(doorSetup, target);
    expect(isDoorTargetOpen(opened, target)).toBe(true);
    expect(isDoorTargetOpen(withDoorTargetToggled(opened, target), target)).toBe(false);
  });

  it('reads and flips a diagonal door', () => {
    const target = { kind: 'diagonal' as const, tile: { x: 5, y: 5 } };
    expect(isDoorTargetOpen(doorSetup, target)).toBe(true);
    expect(isDoorTargetOpen(withDoorTargetToggled(doorSetup, target), target)).toBe(false);
  });

  it('leaves the setup alone when there is no such door', () => {
    expect(withDoorTargetToggled(doorSetup, { kind: 'diagonal', tile: { x: 9, y: 9 } })).toBe(doorSetup);
    expect(withDoorTargetToggled(doorSetup, { kind: 'edge', door: { x: 9, y: 9, side: 'north' } })).toBe(doorSetup);
  });
});
