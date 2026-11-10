import { describe, expect, it } from 'vitest';
import { DEFAULT_WALK_RULES } from '../../simulator/rules';
import type { SimulationSetup } from '../../simulator/simulation';
import { DEFAULT_NPC_OVERLAYS } from './drawSimulation';
import { HIDDEN_SCENE_DISPLAY } from './displaySettings';
import { MAX_RECOMMENDED_SHARE_LENGTH, decodeSharedState, encodeSharedState } from './shareLink';

const setup: SimulationSetup = {
  blockedTiles: [{ x: -3, y: 4 }, { x: 10, y: -7 }],
  walls: [
    { x: 1, y: 2, side: 'east' },
    { x: -5, y: 0, side: 'north' },
    { x: 7, y: 7, side: 'east', low: true },
    { x: 8, y: -7, side: 'north', low: true },
  ],
  diagonalWalls: [
    { x: 6, y: -1, orientation: 'slash' },
    { x: -2, y: 3, orientation: 'backslash' },
    { x: 9, y: 9, orientation: 'slash', low: true },
    { x: -9, y: -9, orientation: 'backslash', low: true },
  ],
  doors: [
    { x: 0, y: 0, side: 'north', open: false },
    { x: -4, y: 2, side: 'east', open: true },
  ],
  diagonalDoors: [
    { x: 8, y: 8, orientation: 'backslash', open: false },
    { x: -9, y: 1, orientation: 'slash', open: true },
  ],
  pillars: [
    { x: 3, y: -5, corner: 'ne' },
    { x: -4, y: 6, corner: 'nw' },
    { x: 1, y: 1, corner: 'se' },
    { x: -1, y: -1, corner: 'sw' },
  ],
  npcs: [
    { spawn: { x: 2, y: -2 }, start: { x: 4, y: -3 }, wanderRange: 4, maxRange: 6, aggressionRange: 7, respawnDelayTicks: 80 },
    { spawn: { x: -20, y: 9 }, start: { x: -20, y: 9 }, wanderRange: 2, maxRange: 4, aggressionRange: 5, respawnDelayTicks: 60 },
  ],
  players: [
    { tile: { x: 0, y: 8 }, kind: 'regular', speed: 2, attack: { npcIndex: 1, range: 10, intervalTicks: 5 } },
    { tile: { x: -1, y: -1 }, kind: 'blocker', speed: 1 },
    { tile: { x: 5, y: 5 }, kind: 'regular', speed: 2 },
  ],
  rules: { ...DEFAULT_WALK_RULES, moveChancePerTick: 0.3, rollWhileMoving: true, stuckDespawnTicks: 120 },
};

function sortedRowMajor<T extends { x: number; y: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y || a.x - b.x);
}

describe('share links', () => {
  it('round-trips guide steps in tick order, and decodes older links with none', () => {
    const steps = [
      { tick: 9, text: 'Close the door' },
      { tick: 0, text: 'Aggro the knight and stand on (2, 3)' },
    ];
    const decoded = decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, steps }));
    expect(decoded!.steps).toEqual([steps[1], steps[0]]);
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null }))!.steps).toEqual([]);
  });

  it('round-trips a setup, the seed and the target tile', () => {
    const encoded = encodeSharedState({ setup, seed: 123456789, targetTile: { x: 3, y: -4 } });
    const decoded = decodeSharedState(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded!.seed).toBe(123456789);
    expect(decoded!.targetTile).toEqual({ x: 3, y: -4 });
    expect(sortedRowMajor(decoded!.setup.blockedTiles!)).toEqual(sortedRowMajor(setup.blockedTiles!));
    expect(sortedRowMajor(decoded!.setup.walls!)).toEqual(sortedRowMajor(setup.walls!));
    expect(sortedRowMajor(decoded!.setup.diagonalWalls!)).toEqual(sortedRowMajor(setup.diagonalWalls!));
    expect(sortedRowMajor(decoded!.setup.doors!)).toEqual(sortedRowMajor(setup.doors!));
    expect(sortedRowMajor(decoded!.setup.diagonalDoors!)).toEqual(sortedRowMajor(setup.diagonalDoors!));
    expect(sortedRowMajor(decoded!.setup.pillars!)).toEqual(sortedRowMajor(setup.pillars!));
    expect(decoded!.setup.npcs).toEqual(setup.npcs);
    expect(decoded!.setup.rules).toEqual(setup.rules);
    expect(decoded!.setup.players).toEqual(setup.players);
  });

  it('round-trips which tile a wall or door stands in', () => {
    const sided: SimulationSetup = {
      ...setup,
      walls: [...setup.walls!, { x: 3, y: 3, side: 'north', farSide: true }, { x: -2, y: 5, side: 'east', low: true, farSide: true }],
      doors: [...setup.doors!, { x: 6, y: -3, side: 'east', open: false, farSide: true }],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: sided, seed: 1, targetTile: null }));
    expect(sortedRowMajor(decoded!.setup.walls!)).toEqual(sortedRowMajor(sided.walls!));
    expect(sortedRowMajor(decoded!.setup.doors!)).toEqual(sortedRowMajor(sided.doors!));
  });

  it('keeps the link short and URL safe', () => {
    const encoded = encodeSharedState({ setup, seed: 1, targetTile: null });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded.length).toBeLessThan(600);
  });

  it('only stores rules that differ from the defaults', () => {
    const plain = encodeSharedState({ setup: { ...setup, rules: DEFAULT_WALK_RULES }, seed: 1, targetTile: null });
    const changed = encodeSharedState({ setup, seed: 1, targetTile: null });
    expect(changed.length).toBeGreaterThan(plain.length);
    expect(decodeSharedState(plain)!.setup.rules).toEqual(DEFAULT_WALK_RULES);
  });

  it('keeps a scene with thousands of walls and obstacles inside the recommended link length', () => {
    const room = (offset: number) => Array.from({ length: 40 }, (_, row) => Array.from({ length: 40 }, (_, column) => ({ x: column + offset, y: row })));
    const blockedTiles = [0, 100, 200].flatMap((offset) => room(offset).flat());
    const walls = Array.from({ length: 1500 }, (_, index) => ({ x: index % 150, y: 50 + Math.floor(index / 150), side: 'east' as const }));
    const large: SimulationSetup = { ...setup, blockedTiles, walls };

    const encoded = encodeSharedState({ setup: large, seed: 5, targetTile: null });
    const decoded = decodeSharedState(encoded)!;

    expect(encoded.length).toBeLessThan(MAX_RECOMMENDED_SHARE_LENGTH);
    expect(sortedRowMajor(decoded.setup.blockedTiles)).toEqual(sortedRowMajor(blockedTiles));
    expect(sortedRowMajor(decoded.setup.walls!)).toEqual(sortedRowMajor(walls));
  });

  it('still opens links made in the older JSON format', () => {
    const legacy = btoa(JSON.stringify({ v: 1, n: [[0, 0, 5, 7, 8, 50]], o: [[1, 2]], w: [[3, 4, 1]], p: [], r: {}, t: [5, 6], s: 9 }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const decoded = decodeSharedState(legacy)!;
    expect(decoded.setup.blockedTiles).toEqual([{ x: 1, y: 2 }]);
    expect(decoded.setup.walls).toEqual([{ x: 3, y: 4, side: 'north' }]);
    expect(decoded.targetTile).toEqual({ x: 5, y: 6 });
    expect(decoded.seed).toBe(9);
  });

  it('rejects a truncated link', () => {
    const encoded = encodeSharedState({ setup, seed: 1, targetTile: null });
    expect(decodeSharedState(encoded.slice(0, encoded.length - 8))).toBeNull();
  });

  it('round-trips a target tile of none', () => {
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null }))!.targetTile).toBeNull();
  });

  it('fills in derived ranges so the link does not depend on defaults', () => {
    const minimal: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 } }], players: [] };
    const decoded = decodeSharedState(encodeSharedState({ setup: minimal, seed: 9, targetTile: null }))!;
    expect(decoded.setup.npcs[0]).toMatchObject({ wanderRange: 5, maxRange: 7, aggressionRange: 8, respawnDelayTicks: 50 });
  });
});

describe('decoding bad links', () => {
  const encode = (payload: unknown) => btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const valid = { v: 1, n: [[0, 0, 5, 7, 8, 50]], o: [], w: [], p: [], r: {}, t: null, s: 1 };

  it('accepts a minimal valid payload', () => {
    expect(decodeSharedState(encode(valid))).not.toBeNull();
  });

  it('rejects text that is not a link', () => {
    expect(decodeSharedState('')).toBeNull();
    expect(decodeSharedState('not base64 !!')).toBeNull();
    expect(decodeSharedState(encode('just a string'))).toBeNull();
    expect(decodeSharedState(encode(null))).toBeNull();
  });

  it('rejects an unknown version', () => {
    expect(decodeSharedState(encode({ ...valid, v: 2 }))).toBeNull();
  });

  it('loads older links with six-value NPCs and four-value players', () => {
    const decoded = decodeSharedState(encode({ ...valid, p: [[3, 4, 1, 1]] }));
    expect(decoded!.setup.npcs[0].start).toEqual({ x: 0, y: 0 });
    expect(decoded!.setup.players).toEqual([
      { tile: { x: 3, y: 4 }, kind: 'blocker', speed: 2, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } },
    ]);
  });

  it('rejects a player that targets an NPC number that cannot exist', () => {
    expect(decodeSharedState(encode({ ...valid, p: [[0, 0, 0, 99, 1]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, p: [[0, 0, 0, 0, 2]] }))).toBeNull();
  });

  it('rejects a link without an NPC or with too many', () => {
    expect(decodeSharedState(encode({ ...valid, n: [] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, n: Array.from({ length: 21 }, () => [0, 0, 5, 7, 8, 50]) }))).toBeNull();
  });

  it('rejects coordinates and ranges that are out of bounds or not whole numbers', () => {
    expect(decodeSharedState(encode({ ...valid, o: [[40000, 0]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, o: [[1.5, 0]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, n: [[0, 0, 500, 7, 8, 50]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, s: -1 }))).toBeNull();
  });

  it('rejects malformed list entries', () => {
    expect(decodeSharedState(encode({ ...valid, w: [[0, 0, 4]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, p: [[0, 0, 1]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, o: 'x' }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, t: [1] }))).toBeNull();
  });

  it('loads older links that have no diagonal walls or doors', () => {
    const decoded = decodeSharedState(encode(valid));
    expect(decoded!.setup.diagonalWalls).toEqual([]);
    expect(decoded!.setup.doors).toEqual([]);
    expect(decoded!.setup.diagonalDoors).toEqual([]);
    expect(decoded!.setup.pillars).toEqual([]);
  });

  it('rejects a malformed list of far-side edges', () => {
    expect(decodeSharedState(encode({ ...valid, E: [[1, 2, 5]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, E: 'no' }))).toBeNull();
  });

  it('rejects malformed diagonal walls, doors and pillars', () => {
    expect(decodeSharedState(encode({ ...valid, d: [[0, 0, 4]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, d: 'x' }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, g: [[0, 0, 0]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, g: [[0, 0, 0, 5]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, i: [[0, 0, 4]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, i: 'x' }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, g: [[99999, 0, 0, 1]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, j: [[0, 0, 0]] }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, j: [[0, 0, 3, 1]] }))).toBeNull();
  });

  it('rejects absurdly long lists', () => {
    expect(decodeSharedState(encode({ ...valid, o: Array.from({ length: 20_001 }, () => [0, 0]) }))).toBeNull();
  });

  it('rejects rule values of the wrong type or range', () => {
    expect(decodeSharedState(encode({ ...valid, r: { moveChancePerTick: 2 } }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, r: { rollWhileMoving: 'yes' } }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, r: { stuckDespawnTicks: -5 } }))).toBeNull();
    expect(decodeSharedState(encode({ ...valid, r: { pidShuffleMinTicks: 200, pidShuffleMaxTicks: 100 } }))).toBeNull();
  });

  it('ignores rule keys it does not know', () => {
    const decoded = decodeSharedState(encode({ ...valid, r: { somethingElse: 1, rollWhileMoving: true } }));
    expect(decoded!.setup.rules).toEqual({ ...DEFAULT_WALK_RULES, rollWhileMoving: true });
  });

  it('round-trips each player’s action sequence', () => {
    const sequenced: SimulationSetup = {
      ...setup,
      players: [
        {
          ...setup.players[0],
          actions: [
            { tick: 3, type: 'walk', to: { x: -4, y: 12 } },
            { tick: 9, type: 'attack', npcIndex: 0 },
            { tick: 20, type: 'walk', to: { x: 2, y: 2 } },
            { tick: 30, type: 'shove', npcIndex: 1 },
            { tick: 40, type: 'binding', spell: 'snare', npcIndex: 0 },
            { tick: 50, type: 'binding', spell: 'entangle', npcIndex: 1 },
            { tick: 60, type: 'binding', spell: 'bind', npcIndex: 1 },
          ],
        },
        setup.players[1],
        { ...setup.players[2], actions: [{ tick: 70, type: 'attack', npcIndex: 1 }] },
      ],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: sequenced, seed: 5, targetTile: null }));
    expect(decoded!.setup.players).toEqual(sequenced.players);
  });

  it('leaves links without sequences byte-for-byte as before', () => {
    const plain = encodeSharedState({ setup, seed: 5, targetTile: null });
    const withEmptyActions = encodeSharedState({
      setup: { ...setup, players: setup.players.map((player) => ({ ...player, actions: [] })) },
      seed: 5,
      targetTile: null,
    });
    expect(withEmptyActions).toBe(plain);
  });

  it('rejects a link whose sequence attacks while already attacking', () => {
    const invalid: SimulationSetup = {
      ...setup,
      players: [{ ...setup.players[0], actions: [{ tick: 4, type: 'attack', npcIndex: 1 }] }, setup.players[1], setup.players[2]],
    };
    expect(decodeSharedState(encodeSharedState({ setup: invalid, seed: 5, targetTile: null }))).toBeNull();
  });

  it('round-trips NPC walk sequences next to player ones', () => {
    const sequenced: SimulationSetup = {
      ...setup,
      npcs: [setup.npcs[0], { ...setup.npcs[1], actions: [{ tick: 4, type: 'walk', to: { x: -18, y: 11 } }, { tick: 12, type: 'walk', to: { x: -22, y: 7 } }] }],
      players: [{ ...setup.players[0], actions: [{ tick: 3, type: 'walk', to: { x: 1, y: 2 } }] }, setup.players[1], setup.players[2]],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: sequenced, seed: 5, targetTile: null }));
    expect(decoded!.setup.npcs).toEqual(sequenced.npcs);
    expect(decoded!.setup.players).toEqual(sequenced.players);
  });

  it('round-trips which players show their true tile, blockers included, next to swampbark and actions', () => {
    const marked: SimulationSetup = {
      ...setup,
      players: [
        { ...setup.players[0], showTrueTile: true, actions: [{ tick: 2, type: 'walk', to: { x: 1, y: 1 } }] },
        { ...setup.players[1], showTrueTile: true },
        { ...setup.players[2], swampbark: true },
      ],
    };
    expect(decodeSharedState(encodeSharedState({ setup: marked, seed: 5, targetTile: null }))!.setup.players).toEqual(marked.players);
  });

  it('adds nothing to the link while no player shows its true tile', () => {
    const plain = encodeSharedState({ setup, seed: 5, targetTile: null });
    const unmarked: SimulationSetup = { ...setup, players: setup.players.map((player) => ({ ...player })) };
    expect(encodeSharedState({ setup: unmarked, seed: 5, targetTile: null })).toBe(plain);
    expect(decodeSharedState(plain)!.setup.players.some((player) => player.showTrueTile)).toBe(false);
  });

  it('round-trips swampbark, with and without action sequences', () => {
    const wearing: SimulationSetup = { ...setup, players: [setup.players[0], setup.players[1], { ...setup.players[2], swampbark: true }] };
    expect(decodeSharedState(encodeSharedState({ setup: wearing, seed: 5, targetTile: null }))!.setup.players).toEqual(wearing.players);

    const sequencedWearer: SimulationSetup = {
      ...wearing,
      players: [{ ...wearing.players[0], actions: [{ tick: 2, type: 'walk', to: { x: 1, y: 1 } }] }, wearing.players[1], wearing.players[2]],
    };
    expect(decodeSharedState(encodeSharedState({ setup: sequencedWearer, seed: 5, targetTile: null }))!.setup.players).toEqual(sequencedWearer.players);
  });

  it('rejects swampbark on a blocker', () => {
    const invalid: SimulationSetup = {
      ...setup,
      players: [setup.players[0], { ...setup.players[1], swampbark: true }, setup.players[2]],
    };
    expect(decodeSharedState(encodeSharedState({ setup: invalid, seed: 5, targetTile: null }))).toBeNull();
  });

  it('round-trips which player each NPC targets', () => {
    const targeted: SimulationSetup = {
      ...setup,
      npcs: [{ ...setup.npcs[0], targetPlayerId: 2 }, { ...setup.npcs[1], targetPlayerId: 0 }],
    };
    expect(decodeSharedState(encodeSharedState({ setup: targeted, seed: 5, targetTile: null }))!.setup.npcs).toEqual(targeted.npcs);

    const onlySecond: SimulationSetup = { ...setup, npcs: [setup.npcs[0], { ...setup.npcs[1], targetPlayerId: 1 }] };
    expect(decodeSharedState(encodeSharedState({ setup: onlySecond, seed: 5, targetTile: null }))!.setup.npcs).toEqual(onlySecond.npcs);
  });

  it('keeps a target when the link also has sequences, swampbark and door swings', () => {
    const busy: SimulationSetup = {
      ...setup,
      npcs: [{ ...setup.npcs[0], targetPlayerId: 1 }, setup.npcs[1]],
      players: [{ ...setup.players[0], actions: [{ tick: 3, type: 'walk', to: { x: 1, y: 2 } }] }, setup.players[1], { ...setup.players[2], swampbark: true }],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: busy, seed: 5, targetTile: null }));
    expect(decoded!.setup.npcs).toEqual(busy.npcs);
    expect(decoded!.setup.players).toEqual(busy.players);
  });

  it('leaves links without targets byte-for-byte as before', () => {
    const plain = encodeSharedState({ setup, seed: 5, targetTile: null });
    const noTargets = encodeSharedState({ setup: { ...setup, npcs: setup.npcs.map((npc) => ({ ...npc })) }, seed: 5, targetTile: null });
    expect(noTargets).toBe(plain);
    expect(decodeSharedState(plain)!.setup.npcs.every((npc) => npc.targetPlayerId === undefined)).toBe(true);
  });

  it('rejects a target player that does not exist', () => {
    const invalid: SimulationSetup = { ...setup, npcs: [{ ...setup.npcs[0], targetPlayerId: 3 }, setup.npcs[1]] };
    expect(decodeSharedState(encodeSharedState({ setup: invalid, seed: 5, targetTile: null }))).toBeNull();
  });

  it('round-trips each door’s hinge and swing side', () => {
    const swung: SimulationSetup = {
      ...setup,
      doors: [
        { x: 0, y: 0, side: 'north', open: false, hingeAtEnd: true },
        { x: -4, y: 2, side: 'east', open: true, swingsHigh: true },
        { x: 7, y: -3, side: 'east', open: false, hingeAtEnd: true, swingsHigh: true },
        { x: 9, y: 9, side: 'north', open: false },
      ],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: swung, seed: 5, targetTile: null }));
    expect(sortedRowMajor(decoded!.setup.doors!)).toEqual(sortedRowMajor(swung.doors!));
  });

  it('leaves links with only default door swings as before', () => {
    const plain = encodeSharedState({ setup, seed: 5, targetTile: null });
    const explicit = encodeSharedState({
      setup: { ...setup, doors: setup.doors!.map((door) => ({ ...door, hingeAtEnd: false, swingsHigh: false })) },
      seed: 5,
      targetTile: null,
    });
    expect(explicit).toBe(plain);
  });

  it('round-trips each diagonal door’s swing direction', () => {
    const swung: SimulationSetup = {
      ...setup,
      diagonalDoors: [
        { x: 8, y: 8, orientation: 'backslash', open: false, swing: 'up' },
        { x: -9, y: 1, orientation: 'slash', open: true, swing: 'left' },
        { x: 3, y: 3, orientation: 'slash', open: false, swing: 'right' },
        { x: 5, y: -5, orientation: 'backslash', open: false },
      ],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: swung, seed: 5, targetTile: null }));
    expect(sortedRowMajor(decoded!.setup.diagonalDoors!)).toEqual(sortedRowMajor(swung.diagonalDoors!));
  });

  it('round-trips diagonal swings together with door swings, swampbark and actions', () => {
    const everything: SimulationSetup = {
      ...setup,
      doors: [{ x: 0, y: 0, side: 'north', open: false, swingsHigh: true }],
      diagonalDoors: [{ x: 8, y: 8, orientation: 'backslash', open: false, swing: 'right' }],
      players: [{ ...setup.players[0], swampbark: true, actions: [{ tick: 2, type: 'walk', to: { x: 1, y: 1 } }] }, setup.players[1], setup.players[2]],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: everything, seed: 5, targetTile: null }))!.setup;
    expect(decoded.diagonalDoors).toEqual(everything.diagonalDoors);
    expect(decoded.doors).toEqual(everything.doors);
    expect(decoded.players).toEqual(everything.players);
  });

  it('leaves links with only default diagonal swings as before', () => {
    const plain = encodeSharedState({ setup, seed: 5, targetTile: null });
    const explicit = encodeSharedState({
      setup: { ...setup, diagonalDoors: setup.diagonalDoors!.map((door) => ({ ...door, swing: 'down' as const })) },
      seed: 5,
      targetTile: null,
    });
    expect(explicit).toBe(plain);
  });

  it('round-trips door open and close actions', () => {
    const withDoorActions: SimulationSetup = {
      ...setup,
      players: [
        {
          ...setup.players[0],
          actions: [
            { tick: 3, type: 'door', door: { x: -4, y: 2, side: 'east' }, open: false },
            { tick: 9, type: 'door', door: { x: 0, y: 0, side: 'north' }, open: true },
            { tick: 12, type: 'walk', to: { x: 1, y: 1 } },
            { tick: 15, type: 'diagonal-door', tile: { x: 8, y: 8 }, open: true },
            { tick: 20, type: 'diagonal-door', tile: { x: -9, y: 1 }, open: false },
          ],
        },
        setup.players[1],
        setup.players[2],
      ],
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: withDoorActions, seed: 5, targetTile: null }));
    expect(decoded!.setup.players).toEqual(withDoorActions.players);
  });

  it('round-trips the guide view, and decodes older links as fitting the scene', () => {
    const follow = { mode: 'follow', radius: 12, playerIndex: 1 } as const;
    const fixed = { mode: 'static', bounds: { minX: -8, maxX: 14, minY: -3, maxY: 20 } } as const;
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, guideView: follow }))!.guideView).toEqual(follow);
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, guideView: fixed }))!.guideView).toEqual(fixed);
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null }))!.guideView).toEqual({ mode: 'fit' });
  });

  it('round-trips the view of each guide step, and keeps steps without one', () => {
    const fixed = { mode: 'static', bounds: { minX: -8, maxX: 14, minY: -3, maxY: 20 } } as const;
    const steps = [
      { tick: 9, text: 'Close the door', view: { mode: 'fit' } as const },
      { tick: 0, text: 'Aggro the knight', view: fixed },
      { tick: 4, text: 'Walk away' },
      { tick: 6, text: 'Follow along', view: { mode: 'follow', radius: 6, playerIndex: 1 } as const },
    ];
    const decoded = decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, steps, guideView: fixed }))!;
    expect(decoded.steps).toEqual([steps[1], steps[2], steps[3], steps[0]]);
    expect(decoded.guideView).toEqual(fixed);
  });

  it('rejects a step view that is out of range', () => {
    const steps = [{ tick: 0, text: 'Go', view: { mode: 'follow', radius: 500, playerIndex: 0 } as const }];
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, steps }))).toBeNull();
  });

  it('keeps labels, steps and the guide view together', () => {
    const guideView = { mode: 'follow', radius: 5, playerIndex: 0 } as const;
    const labelled = { ...setup, tileLabels: [{ x: 1, y: 2, text: 'A' }] };
    const steps = [{ tick: 4, text: 'Go' }];
    const decoded = decodeSharedState(encodeSharedState({ setup: labelled, seed: 3, targetTile: null, steps, guideView }));
    expect(decoded!.setup.tileLabels).toEqual(labelled.tileLabels);
    expect(decoded!.steps).toEqual(steps);
    expect(decoded!.guideView).toEqual(guideView);
  });

  it('rejects a guide view with an out of range radius or inverted tiles', () => {
    const radius = { mode: 'follow', radius: 500, playerIndex: 0 } as const;
    const inverted = { mode: 'static', bounds: { minX: 5, maxX: 1, minY: 0, maxY: 1 } } as const;
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, guideView: radius }))).toBeNull();
    expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, guideView: inverted }))).toBeNull();
  });

  it('round-trips tile and NPC labels together with steps', () => {
    const labelled: SimulationSetup = {
      ...setup,
      tileLabels: [
        { x: 3, y: -2, text: 'A' },
        { x: -7, y: 4, text: 'Bank booth' },
      ],
      npcs: setup.npcs.map((npc, index) => (index === 1 ? { ...npc, label: 'Knight ✓' } : npc)),
    };
    const decoded = decodeSharedState(encodeSharedState({ setup: labelled, seed: 3, targetTile: null, steps: [{ tick: 2, text: 'Go' }] }));
    expect(decoded!.setup.tileLabels).toEqual(labelled.tileLabels);
    expect(decoded!.setup.npcs.map((npc) => npc.label)).toEqual(setup.npcs.map((_, index) => (index === 1 ? 'Knight ✓' : undefined)));
    expect(decoded!.steps).toEqual([{ tick: 2, text: 'Go' }]);
  });

  it('round-trips a tile label with empty text', () => {
    const marked: SimulationSetup = { ...setup, tileLabels: [{ x: 2, y: 3, text: '', color: '#ff0000' }, { x: -1, y: 0, text: '' }] };
    const decoded = decodeSharedState(encodeSharedState({ setup: marked, seed: 3, targetTile: null }));
    expect(decoded!.setup.tileLabels).toEqual(marked.tileLabels);
  });

  it('leaves links without labels byte-for-byte as before', () => {
    const plain = encodeSharedState({ setup, seed: 3, targetTile: null });
    const withEmptyLabels = encodeSharedState({ setup: { ...setup, tileLabels: [] }, seed: 3, targetTile: null });
    expect(withEmptyLabels).toBe(plain);
    expect(decodeSharedState(plain)!.setup.tileLabels).toEqual([]);
  });

  it('rejects an NPC label for an NPC that does not exist', () => {
    const linkFor = (npcLabels: unknown) => {
      const payload = { v: 1, n: [[0, 0, 5, 10, 15, 8]], o: [], w: [], p: [], f: npcLabels, r: {}, t: null, s: 1 };
      return btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    expect(decodeSharedState(linkFor([[0, 'x']]))!.setup.npcs[0].label).toBe('x');
    expect(decodeSharedState(linkFor([[4, 'x']]))).toBeNull();
  });

  it('round-trips label colours, with or without a guide view', () => {
    const coloured: SimulationSetup = {
      ...setup,
      tileLabels: [
        { x: 1, y: 2, text: 'A', color: '#ff8800' },
        { x: -3, y: 4, text: 'Bank' },
      ],
      npcs: setup.npcs.map((npc, index) => (index === 1 ? { ...npc, label: 'Knight', labelColor: '#0a0b0c' } : npc)),
    };
    for (const guideView of [undefined, { mode: 'follow' as const, radius: 5, playerIndex: 0 }]) {
      const decoded = decodeSharedState(encodeSharedState({ setup: coloured, seed: 3, targetTile: null, guideView }));
      expect(decoded!.setup.tileLabels).toEqual(coloured.tileLabels);
      expect(decoded!.setup.npcs.map((npc) => npc.labelColor)).toEqual(setup.npcs.map((_, index) => (index === 1 ? '#0a0b0c' : undefined)));
      expect(decoded!.guideView).toEqual(guideView ?? { mode: 'fit' });
    }
  });

  it('round-trips NPC colours alongside a display section', () => {
    const colored: SimulationSetup = { ...setup, npcs: setup.npcs.map((npc, index) => (index === 1 ? { ...npc, color: '#0a0b0c' } : npc)) };
    for (const display of [undefined, { showBlockFlags: true, showPlayerPaths: false, showMap: true, npcOverlays: [] }]) {
      const decoded = decodeSharedState(encodeSharedState({ setup: colored, seed: 3, targetTile: null, display }));
      expect(decoded!.setup.npcs.map((npc) => npc.color)).toEqual(setup.npcs.map((_, index) => (index === 1 ? '#0a0b0c' : undefined)));
    }
  });

  it('round-trips player labels and their colours, alongside the sections before them', () => {
    const labelled: SimulationSetup = {
      ...setup,
      players: setup.players.map((player, index) => (index === 0 ? { ...player, label: 'Splash', labelColor: '#0a0b0c' } : index === 1 ? { ...player, label: 'B' } : player)),
    };
    for (const display of [undefined, { showBlockFlags: true, showPlayerPaths: false, showMap: true, npcOverlays: [] }]) {
      const decoded = decodeSharedState(encodeSharedState({ setup: labelled, seed: 3, targetTile: null, display }));
      expect(decoded!.setup.players.map((player) => [player.label, player.labelColor])).toEqual(
        setup.players.map((_, index) => (index === 0 ? ['Splash', '#0a0b0c'] : index === 1 ? ['B', undefined] : [undefined, undefined])),
      );
    }
  });

  describe('display', () => {
    const shown = { showBlockFlags: true, showPlayerPaths: false, showMap: true, npcOverlays: [{ ...DEFAULT_NPC_OVERLAYS, wanderRange: false, despawnTimer: false }, DEFAULT_NPC_OVERLAYS] };

    it('round-trips the visibility toggles, dropping trailing overlays that show everything', () => {
      const decoded = decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, display: shown }));
      expect(decoded!.display).toEqual({ ...shown, npcOverlays: [shown.npcOverlays[0]] });
    });

    it('round-trips an NPC showing its true tile and leaves it off for NPCs the link says nothing about', () => {
      const display = { showBlockFlags: false, showPlayerPaths: true, showMap: true, npcOverlays: [{ ...DEFAULT_NPC_OVERLAYS, trueTile: true }, DEFAULT_NPC_OVERLAYS] };
      const decoded = decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, display }))!.display!;
      expect(decoded.npcOverlays).toEqual([{ ...DEFAULT_NPC_OVERLAYS, trueTile: true }]);
      expect(DEFAULT_NPC_OVERLAYS.trueTile).toBe(false);
    });

    it('keeps paths on when only they are on', () => {
      const display = { showBlockFlags: false, showPlayerPaths: true, showMap: true, npcOverlays: [] };
      expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, display }))!.display).toEqual(display);
    });

    it('round-trips a hidden map and shows the map for links that never said', () => {
      const hidden = { showBlockFlags: false, showPlayerPaths: false, showMap: false, npcOverlays: [] };
      expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, display: hidden }))!.display).toEqual(hidden);
      expect(HIDDEN_SCENE_DISPLAY.showMap).toBe(true);
    });

    it('decodes links without a display section as hiding every toggle, and does not add one for hidden toggles', () => {
      const plain = encodeSharedState({ setup, seed: 1, targetTile: null });
      expect(decodeSharedState(plain)!.display).toEqual(HIDDEN_SCENE_DISPLAY);
      expect(encodeSharedState({ setup, seed: 1, targetTile: null, display: HIDDEN_SCENE_DISPLAY })).toBe(plain);
    });

    it('keeps the display together with every other trailing section', () => {
      const guideView = { mode: 'follow', radius: 5, playerIndex: 0 } as const;
      const steps = [{ tick: 2, text: 'Go' }];
      const decoded = decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, steps, guideView, display: shown }))!;
      expect(decoded.steps).toEqual(steps);
      expect(decoded.guideView).toEqual(guideView);
      expect(decoded.display!.showBlockFlags).toBe(true);
    });

    it('rejects a display with more overlays than NPCs', () => {
      const tooMany = { showBlockFlags: false, showPlayerPaths: true, showMap: true, npcOverlays: setup.npcs.map(() => ({ ...DEFAULT_NPC_OVERLAYS, path: false })).concat({ ...DEFAULT_NPC_OVERLAYS, path: false }) };
      expect(decodeSharedState(encodeSharedState({ setup, seed: 1, targetTile: null, display: tooMany }))).toBeNull();
    });
  });
});
