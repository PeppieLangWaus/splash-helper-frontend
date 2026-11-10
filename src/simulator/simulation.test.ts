import { describe, expect, it } from 'vitest';
import { runBatch } from './batch';
import { tileKey } from './grid';
import { advanceTick, createSimulation, isNpcDespawned, isNpcInCombat, sendPlayerTo, setAttacksPaused, ticksUntilStuckDespawn } from './simulation';
import type { SimulationSetup } from './simulation';
import { chebyshevDistance } from './tile';

const baseSetup = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => ({
  blockedTiles: [],
  npcs: [{ spawn: { x: 1, y: 1 }, wanderRange: 5 }],
  rules: { moveChancePerTick: 0, shufflePids: false },
  ...overrides,
  players: (overrides.players ?? []).map((player) => ({ speed: 1, ...player })),
});

const flagAt = (state: ReturnType<typeof createSimulation>, x: number, y: number) =>
  state.grid.entityFlags.has(tileKey({ x, y }));

describe('random walk', () => {
  it('never moves with a wander range of zero', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 5, y: 5 }, wanderRange: 0 }],
      rules: { moveChancePerTick: 1, shufflePids: false },
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 200; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 5, y: 5 });
  });

  it('never moves when the move chance is zero', () => {
    const state = createSimulation(baseSetup(), 1);
    for (let i = 0; i < 200; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
  });

  it('stays within its wander range of the spawn tile', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 5 }],
      rules: { moveChancePerTick: 0.5, shufflePids: false },
    });
    const state = createSimulation(setup, 2);
    for (let i = 0; i < 3000; i++) {
      advanceTick(state);
      expect(chebyshevDistance(state.npcs[0].tile, { x: 10, y: 10 })).toBeLessThanOrEqual(5);
    }
  });

  it('replays identically for the same seed', () => {
    const setup = baseSetup({ rules: { moveChancePerTick: 0.3, shufflePids: false } });
    const trace = (seed: number) => {
      const state = createSimulation(setup, seed);
      return Array.from({ length: 200 }, () => {
        advanceTick(state);
        return { ...state.npcs[0].tile };
      });
    };
    expect(trace(7)).toEqual(trace(7));
    expect(trace(7)).not.toEqual(trace(8));
  });

  it('does not roll a new destination while moving unless allowed', () => {
    const wanderStarts = (rollWhileMoving: boolean) => {
      const setup = baseSetup({
        npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 5 }],
        rules: { moveChancePerTick: 1, rollWhileMoving, shufflePids: false },
      });
      const state = createSimulation(setup, 3);
      state.npcs[0].destination = { x: 15, y: 10 };
      return Array.from({ length: 3 }, () => advanceTick(state))
        .flat()
        .filter((event) => event.type === 'wander-started').length;
    };

    expect(wanderStarts(false)).toBe(0);
    expect(wanderStarts(true)).toBeGreaterThan(0);
  });

  it('abandons a path that terrain makes impossible without despawning', () => {
    const setup = baseSetup({ blockedTiles: [{ x: 2, y: 1 }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };
    const events = advanceTick(state);
    expect(events.map((event) => event.type)).toEqual(['npc-path-abandoned']);
    expect(state.npcs[0].destination).toBeNull();
    expect(state.npcs[0].unmovedTicks).toBe(1);
  });
});

describe('tile blocking', () => {
  it('cannot step diagonally between two blocked tiles', () => {
    const setup = baseSetup({ players: [{ tile: { x: 2, y: 1 } }, { tile: { x: 1, y: 2 } }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 4, y: 4 };

    const events = advanceTick(state);

    expect(events.map((event) => event.type)).toEqual(['npc-blocked']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
    expect(state.npcs[0].destination).toEqual({ x: 4, y: 4 });
  });

  it('does not cut a diagonal corner past a single blocked tile, stepping straight instead', () => {
    const setup = baseSetup({ players: [{ tile: { x: 2, y: 1 } }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 4, y: 4 };

    expect(advanceTick(state).map((event) => event.type)).toEqual(['npc-moved']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 2 });
  });

  it('halts at an occupied tile but keeps the path', () => {
    const setup = baseSetup({ players: [{ tile: { x: 2, y: 1 } }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };

    const events = advanceTick(state);

    expect(events.map((event) => event.type)).toEqual(['npc-blocked']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
    expect(state.npcs[0].destination).toEqual({ x: 5, y: 1 });
    expect(state.npcs[0].unmovedTicks).toBe(1);
  });

  it('resumes the old path once the tile is free', () => {
    const setup = baseSetup({ players: [{ tile: { x: 2, y: 1 }, route: [{ x: 2, y: 5 }] }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };
    state.rules.playersBeforeNpcs = false;

    advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });

    advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 2, y: 1 });
  });

  it('clears a tile when one occupant leaves even though another still stands there', () => {
    const setup = baseSetup({
      players: [
        { tile: { x: 6, y: 6 } },
        { tile: { x: 6, y: 7 }, route: [{ x: 6, y: 6 }] },
      ],
    });
    const state = createSimulation(setup, 1);
    advanceTick(state);
    expect(state.players[1].tile).toEqual({ x: 6, y: 6 });
    expect(flagAt(state, 6, 6)).toBe(true);

    state.players[1].route = [{ x: 6, y: 7 }];
    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 6, y: 6 });
    expect(flagAt(state, 6, 6)).toBe(false);
  });

  it('lets an NPC through a tile a player vacates earlier in the same tick', () => {
    const makeState = (playersBeforeNpcs: boolean) => {
      const setup = baseSetup({
        players: [{ tile: { x: 2, y: 1 }, route: [{ x: 2, y: 2 }] }],
        rules: { moveChancePerTick: 0, shufflePids: false, playersBeforeNpcs },
      });
      const state = createSimulation(setup, 1);
      state.npcs[0].destination = { x: 5, y: 1 };
      return state;
    };

    const playersFirst = makeState(true);
    advanceTick(playersFirst);
    expect(playersFirst.npcs[0].tile).toEqual({ x: 2, y: 1 });

    const npcsFirst = makeState(false);
    advanceTick(npcsFirst);
    expect(npcsFirst.npcs[0].tile).toEqual({ x: 1, y: 1 });
  });
});

describe('blockers', () => {
  const blockerSetup = (blockerPid: number, regularPid: number) =>
    baseSetup({
      players: [
        { tile: { x: 8, y: 8 }, kind: 'blocker', pid: blockerPid },
        { tile: { x: 8, y: 8 }, kind: 'regular', pid: regularPid, route: [{ x: 8, y: 9 }] },
      ],
    });

  it('keeps the flag set when the blocker is processed after the player who leaves', () => {
    const state = createSimulation(blockerSetup(2, 1), 1);
    advanceTick(state);
    expect(flagAt(state, 8, 8)).toBe(true);
  });

  it('leaves the flag clear for a tick when the blocker is processed first, then re-sets it', () => {
    const state = createSimulation(blockerSetup(1, 2), 1);
    advanceTick(state);
    expect(flagAt(state, 8, 8)).toBe(false);
    advanceTick(state);
    expect(flagAt(state, 8, 8)).toBe(true);
  });
});

describe('stuck NPCs', () => {
  it('despawns an NPC that has not moved for the stuck limit even if it never tried to move', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 1, y: 1 }, wanderRange: 3, respawnDelayTicks: 2 }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 5 },
    });
    const state = createSimulation(setup, 1);

    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(ticksUntilStuckDespawn(state, state.npcs[0])).toBe(1);
    expect(isNpcDespawned(state.npcs[0])).toBe(false);

    advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(true);
  });

  it('never despawns a stationary NPC with no walk in progress', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 1, y: 1 }, wanderRange: 0 }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 5 },
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 20; i++) advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(false);
    expect(ticksUntilStuckDespawn(state, state.npcs[0])).toBe(5);
  });

  it('counts down a stationary NPC once it is ordered to walk and cannot move', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 1, y: 1 }, wanderRange: 0, respawnDelayTicks: 2 }],
      players: [{ tile: { x: 2, y: 1 } }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 3 },
    });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(true);
  });

  it('resets the countdown to the full limit whenever the NPC moves', () => {
    const setup = baseSetup({ rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 10 } });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(ticksUntilStuckDespawn(state, state.npcs[0])).toBe(7);

    state.npcs[0].destination = { x: 4, y: 1 };
    advanceTick(state);
    expect(ticksUntilStuckDespawn(state, state.npcs[0])).toBe(10);
  });

  it('despawns after the stuck limit and respawns at the spawn tile after the delay', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 1, y: 1 }, respawnDelayTicks: 2 }],
      players: [{ tile: { x: 2, y: 1 } }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 3 },
    });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };

    for (let i = 0; i < 2; i++) advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(false);

    const third = advanceTick(state);
    expect(third.map((event) => event.type)).toContain('npc-despawned');
    expect(flagAt(state, 1, 1)).toBe(false);

    advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(true);

    const sixth = advanceTick(state);
    expect(sixth.map((event) => event.type)).toEqual(['npc-respawned']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
    expect(state.npcs[0].destination).toBeNull();
    expect(state.npcs[0].unmovedTicks).toBe(0);
    expect(flagAt(state, 1, 1)).toBe(true);
  });
});

describe('player pids', () => {
  it('reshuffles on schedule and keeps the pids a permutation', () => {
    const setup = baseSetup({
      players: [{ tile: { x: 3, y: 3 } }, { tile: { x: 4, y: 4 } }, { tile: { x: 5, y: 5 } }],
      rules: { moveChancePerTick: 0, shufflePids: true, pidShuffleMinTicks: 3, pidShuffleMaxTicks: 3 },
    });
    const state = createSimulation(setup, 4);

    expect(advanceTick(state).length).toBe(0);
    expect(advanceTick(state).length).toBe(0);
    expect(advanceTick(state).map((event) => event.type)).toEqual(['pids-shuffled']);
    expect(state.players.map((player) => player.pid).sort()).toEqual([0, 1, 2]);
  });
});

describe('route following', () => {
  it('runs two tiles per tick and crosses checkpoints without losing a step', () => {
    const setup = baseSetup({
      players: [{ tile: { x: 0, y: 5 }, speed: 2, route: [{ x: 1, y: 5 }, { x: 4, y: 5 }] }],
    });
    const state = createSimulation(setup, 1);
    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 2, y: 5 });
  });
});

describe('runBatch', () => {
  it('records visits only inside the wander box and counts every simulated tick', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 15, y: 15 }, wanderRange: 5 }],
      rules: { moveChancePerTick: 0.26, shufflePids: false },
    });
    const result = runBatch(setup, { runs: 20, ticksPerRun: 400, seed: 1 });

    expect(result.ticksSimulated).toBe(8000);
    expect([...result.visits.values()].reduce((sum, count) => sum + count, 0)).toBe(8000);
    expect(result.maxDistanceFromSpawn).toBeLessThanOrEqual(5);
    expect(result.visits.get(tileKey({ x: 15, y: 15 }))).toBeGreaterThan(0);
  });
});

describe('edge walls', () => {
  it('stops an NPC at a wall between tiles and abandons the path', () => {
    const setup = baseSetup({ walls: [{ x: 2, y: 1, side: 'east' }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 6, y: 1 };

    const trace: string[] = [];
    for (let i = 0; i < 4; i++) trace.push(...advanceTick(state).map((event) => event.type));

    expect(trace).toEqual(['npc-moved', 'npc-path-abandoned']);
    expect(state.npcs[0].tile).toEqual({ x: 2, y: 1 });
  });
});

describe('combat', () => {
  const splasher = (tile: { x: number; y: number }) => ({
    tile,
    attack: { npcIndex: 0, range: 10, intervalTicks: 5 },
  });
  const combatSetup = (players: SimulationSetup['players'], extra: Partial<SimulationSetup> = {}): SimulationSetup =>
    baseSetup({
      npcs: [{ spawn: { x: 15, y: 15 }, wanderRange: 5 }],
      players,
      ...extra,
    });

  it('derives the max range and aggression range from the wander range', () => {
    const state = createSimulation(combatSetup([]), 1);
    expect(state.npcs[0].wanderRange).toBe(5);
    expect(state.npcs[0].maxRange).toBe(7);
    expect(state.npcs[0].aggressionRange).toBe(8);
  });

  it('walks to the closest tile beside a player who attacks from inside the aggression range', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 21 })]), 1);
    const events = advanceTick(state);

    expect(events.map((event) => event.type)).toEqual(['npc-attacked', 'npc-combat-mode', 'npc-moved']);
    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 20 });
    expect(state.npcs[0].combatMode).toBe('chasing');

    advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 20 });
  });

  it('runs straight away from a player who attacks from outside the aggression range, up to the edge of its max range', () => {
    const longRangeSplasher = { tile: { x: 15, y: 24 }, attack: { npcIndex: 0, range: 20, intervalTicks: 5 } };
    const state = createSimulation(combatSetup([longRangeSplasher]), 1);
    const firstTick = advanceTick(state);
    expect(firstTick.find((event) => event.type === 'npc-attacked')).toMatchObject({ fromOutsideAggression: true });

    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('retreating');
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 10 });

    for (let i = 0; i < 6; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 8 });
  });

  describe('chasing into melee range', () => {
    const chase = (npcStart: { x: number; y: number }, player: { x: number; y: number }) => {
      const setup = baseSetup({
        npcs: [{ spawn: { x: 0, y: 0 }, start: npcStart, wanderRange: 15 }],
        players: [{ tile: player, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } }],
      });
      const state = createSimulation(setup, 1);
      advanceTick(state);
      return state.npcs[0].tile;
    };

    it('takes the one step that lands beside the target when only one direction does', () => {
      expect(chase({ x: -1, y: 9 }, { x: -3, y: 10 })).toEqual({ x: -2, y: 10 });
    });

    it('prefers east over south when both steps land beside the target', () => {
      expect(chase({ x: -2, y: 10 }, { x: -1, y: 9 })).toEqual({ x: -1, y: 10 });
    });

    it('heads for the tile it would pick on open ground even when a wall is in the way', () => {
      const setup = baseSetup({
        npcs: [{ spawn: { x: 0, y: 0 }, start: { x: 0, y: 0 }, wanderRange: 15 }],
        players: [{ tile: { x: 0, y: 6 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } }],
        walls: Array.from({ length: 21 }, (_, index) => ({ x: index - 10, y: 2, side: 'north' as const, low: true })),
      });
      const state = createSimulation(setup, 1);
      for (let i = 0; i < 10; i++) advanceTick(state);
      expect(state.npcs[0].tile).toEqual({ x: 0, y: 2 });
    });

    it('stays put, keeping its aggro, once it stands beside the target with a wall between them', () => {
      const setup = baseSetup({
        npcs: [{ spawn: { x: 2, y: 5 }, start: { x: 3, y: 9 }, wanderRange: 15 }],
        players: [{ tile: { x: 2, y: 10 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } }],
        walls: [{ x: 2, y: 9, side: 'north', low: true }],
      });
      const state = createSimulation(setup, 1);
      const visited = new Set<string>();
      for (let i = 0; i < 30; i++) {
        advanceTick(state);
        visited.add(`${state.npcs[0].tile.x},${state.npcs[0].tile.y}`);
      }
      expect(state.npcs[0].tile).toEqual({ x: 2, y: 9 });
      expect([...visited].filter((tile) => tile !== '2,9').length).toBeLessThanOrEqual(1);
      expect(state.npcs[0].combatMode).toBe('chasing');
      expect(isNpcInCombat(state, state.npcs[0])).toBe(true);
    });

    it('prefers west over north when both steps land beside the target', () => {
      expect(chase({ x: 2, y: 1 }, { x: 1, y: 2 })).toEqual({ x: 1, y: 1 });
    });

    describe('with an NPC standing on the preferred tile', () => {
      const chaseBesideNpc = (southIsBarred: boolean) => {
        const setup = baseSetup({
          blockedTiles: [{ x: -1, y: 1 }],
          walls: southIsBarred ? [{ x: 0, y: 0, side: 'north', low: true }] : [],
          npcs: [
            { spawn: { x: 0, y: 0 }, wanderRange: 15 },
            { spawn: { x: -1, y: 0 }, wanderRange: 0 },
          ],
          players: [{ tile: { x: -1, y: 5 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } }],
        });
        const state = createSimulation(setup, 1);
        const events = advanceTick(state);
        return { state, events };
      };

      it('steps around it the way it would around an obstacle', () => {
        const { state } = chaseBesideNpc(false);
        expect(state.npcs[0].tile).toEqual({ x: 0, y: 1 });
      });

      it('reports being blocked when every remaining step is occupied', () => {
        const { state, events } = chaseBesideNpc(true);
        expect(state.npcs[0].tile).toEqual({ x: 0, y: 0 });
        expect(events).toContainEqual(expect.objectContaining({ type: 'npc-blocked', npcIndex: 0, wanted: { x: -1, y: 0 } }));
      });
    });
  });

  it('follows a player onto the aggression range tiles past its max range', () => {
    const singleHit = { tile: { x: 23, y: 17 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } };
    const setup = combatSetup([singleHit], { npcs: [{ spawn: { x: 15, y: 15 }, start: { x: 22, y: 15 }, wanderRange: 5 }] });
    const state = createSimulation(setup, 1);

    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('chasing');
    expect(state.npcs[0].tile).toEqual({ x: 23, y: 16 });
  });

  it('keeps chasing a player who stays inside the aggression range without attacking again', () => {
    const singleHit = { tile: { x: 23, y: 17 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } };
    const setup = combatSetup([singleHit], {
      npcs: [{ spawn: { x: 15, y: 15 }, start: { x: 22, y: 15 }, wanderRange: 5 }],
      rules: { moveChancePerTick: 1, shufflePids: false },
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    sendPlayerTo(state, 0, { x: 23, y: 12 });
    for (let i = 0; i < 60; i++) advanceTick(state);

    expect(isNpcInCombat(state, state.npcs[0])).toBe(true);
    expect(state.npcs[0].combatMode).toBe('chasing');
    const { tile: npcTile } = state.npcs[0];
    const { tile: playerTile } = state.players[0];
    expect(Math.abs(npcTile.x - playerTile.x) + Math.abs(npcTile.y - playerTile.y)).toBe(1);
  });

  it('loses interest and goes back to wandering once the player leaves the aggression range', () => {
    const singleHit = { tile: { x: 23, y: 17 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } };
    const setup = combatSetup([singleHit], {
      npcs: [{ spawn: { x: 15, y: 15 }, start: { x: 22, y: 15 }, wanderRange: 5 }],
      rules: { moveChancePerTick: 0.5, shufflePids: false },
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(isNpcInCombat(state, state.npcs[0])).toBe(true);

    sendPlayerTo(state, 0, { x: 26, y: 17 });
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 26, y: 17 });
    expect(isNpcInCombat(state, state.npcs[0])).toBe(false);
    expect(state.npcs[0].combatMode).toBe('none');

    const visitedTiles = new Set<string>();
    for (let i = 0; i < 40; i++) {
      advanceTick(state);
      visitedTiles.add(`${state.npcs[0].tile.x},${state.npcs[0].tile.y}`);
    }
    expect(visitedTiles.size).toBeGreaterThan(1);
  });

  it('treats an attacker on the corner tile past the max range as outside the aggression range', () => {
    const fromCorner = createSimulation(combatSetup([splasher({ x: 23, y: 23 })]), 1);
    expect(advanceTick(fromCorner).find((event) => event.type === 'npc-attacked')).toMatchObject({
      fromOutsideAggression: true,
    });

    const besideCorner = createSimulation(combatSetup([splasher({ x: 23, y: 22 })]), 1);
    expect(advanceTick(besideCorner).find((event) => event.type === 'npc-attacked')).toMatchObject({
      fromOutsideAggression: false,
    });
  });

  it('runs diagonally into the corner of its max range', () => {
    const singleHit = { tile: { x: 24, y: 24 }, attack: { npcIndex: 0, range: 10, intervalTicks: 100 } };
    const state = createSimulation(combatSetup([singleHit]), 1);
    for (let i = 0; i < 8; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 8, y: 8 });
  });

  it('slides along a wall while retreating diagonally', () => {
    const setup = combatSetup([splasher({ x: 24, y: 24 })], { walls: [{ x: 15, y: 14, side: 'north' }] });
    const state = createSimulation(setup, 1);
    advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 14, y: 15 });
  });

  it('switches from retreating to chasing when the player attacks again from inside the aggression range', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 24 })]), 1);
    const modes: string[] = [];
    for (let tick = 1; tick <= 25; tick++) {
      if (tick === 3) sendPlayerTo(state, 0, { x: 15, y: 20 });
      for (const event of advanceTick(state)) {
        if (event.type === 'npc-combat-mode') modes.push(event.mode);
      }
    }
    expect(modes).toEqual(['retreating', 'chasing']);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 19 });
  });

  it('walks to a tile with line of sight before attacking', () => {
    const setup = combatSetup([splasher({ x: 15, y: 21 })], { walls: [{ x: 15, y: 18, side: 'north' }] });
    const state = createSimulation(setup, 1);
    const attackTicks: number[] = [];
    for (let i = 0; i < 12; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    expect(state.players[0].tile).not.toEqual({ x: 15, y: 21 });
    expect(attackTicks.length).toBeGreaterThan(0);
  });

  it('does not attack from a spot with no line of sight that it cannot leave', () => {
    const cell = [
      { x: 14, y: 21, side: 'east' as const },
      { x: 15, y: 21, side: 'east' as const },
      { x: 15, y: 21, side: 'north' as const },
      { x: 15, y: 20, side: 'north' as const },
    ];
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 21 })], { walls: cell }), 1);
    const attackTicks: number[] = [];
    for (let i = 0; i < 12; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    expect(attackTicks).toEqual([]);
    expect(state.players[0].tile).toEqual({ x: 15, y: 21 });
    expect(state.npcs[0].combatMode).toBe('none');
  });

  it('walks into attack range when the NPC is too far away, then attacks', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 40 })]), 1);
    const attackTicks: number[] = [];
    for (let i = 0; i < 25; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    const { tile } = state.players[0];
    expect(Math.max(Math.abs(tile.x - state.npcs[0].tile.x), Math.abs(tile.y - state.npcs[0].tile.y))).toBeLessThanOrEqual(11);
    expect(attackTicks.length).toBeGreaterThan(0);
  });

  it('keeps following an NPC that moves out of range', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 24 })]), 1);
    for (let i = 0; i < 20; i++) advanceTick(state);
    const { tile } = state.players[0];
    expect(Math.max(Math.abs(tile.x - state.npcs[0].tile.x), Math.abs(tile.y - state.npcs[0].tile.y))).toBeLessThanOrEqual(11);
  });

  it('overshoots into range when running after an NPC that stepped just out of it', () => {
    const runner = { ...splasher({ x: 15, y: 26 }), speed: 2 as const };
    const state = createSimulation(combatSetup([runner]), 1);
    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 15, y: 24 });

    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 15, y: 24 });
    expect(state.players[0].route).toEqual([]);
  });

  it('closes only one tile per tick when walking instead of running', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 26 })]), 1);
    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 15, y: 25 });
  });

  it('walks a clicked route all the way even when it is already in range', () => {
    const state = createSimulation(combatSetup([{ ...splasher({ x: 15, y: 24 }), speed: 2 as const }]), 1);
    sendPlayerTo(state, 0, { x: 15, y: 19 });
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 15, y: 19 });
  });

  it('finishes a clicked route before repositioning', () => {
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 24 })]), 1);
    sendPlayerTo(state, 0, { x: 15, y: 60 });
    advanceTick(state);
    expect(state.players[0].tile.y).toBeGreaterThan(24);
  });

  it('stays put while attacks are paused and never moves a blocker', () => {
    const blocker = { tile: { x: 15, y: 40 }, kind: 'blocker' as const, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } };
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 40 }), blocker]), 1);
    setAttacksPaused(state, true);
    for (let i = 0; i < 5; i++) advanceTick(state);
    expect(state.players.map((player) => player.tile)).toEqual([{ x: 15, y: 40 }, { x: 15, y: 40 }]);

    setAttacksPaused(state, false);
    for (let i = 0; i < 5; i++) advanceTick(state);
    expect(state.players[0].tile.y).toBeLessThan(40);
    expect(state.players[1].tile).toEqual({ x: 15, y: 40 });
  });

  it('attacks over a low barrier that still blocks the NPC', () => {
    const setup = combatSetup([splasher({ x: 15, y: 21 })], { walls: [{ x: 15, y: 18, side: 'north', low: true }] });
    const state = createSimulation(setup, 1);
    const attackTicks: number[] = [];
    for (let i = 0; i < 12; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    expect(attackTicks.length).toBeGreaterThan(0);
    expect(state.npcs[0].tile.y).toBeLessThanOrEqual(18);
  });

  it('attacks again once line of sight is open', () => {
    const setup = combatSetup([splasher({ x: 15, y: 21 })], { walls: [{ x: 15, y: 18, side: 'north' }] });
    const state = createSimulation(setup, 1);
    sendPlayerTo(state, 0, { x: 16, y: 21 });
    const attackTicks: number[] = [];
    for (let i = 0; i < 4; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    expect(attackTicks.length).toBeGreaterThan(0);
  });

  it('stops retreating when the attacker is beyond the retreat interaction range from spawn', () => {
    const longRange = { npcIndex: 0, range: 30, intervalTicks: 5 };
    const farSetup = combatSetup([{ tile: { x: 35, y: 15 }, attack: longRange }], {});
    const farState = createSimulation(farSetup, 1);
    for (let i = 0; i < 5; i++) advanceTick(farState);
    expect(farState.npcs[0].combatMode).toBe('retreating');
    expect(farState.npcs[0].tile).toEqual({ x: 15, y: 15 });

    const nearSetup = combatSetup([{ tile: { x: 32, y: 15 }, attack: longRange }], {});
    const nearState = createSimulation(nearSetup, 1);
    for (let i = 0; i < 5; i++) advanceTick(nearState);
    expect(nearState.npcs[0].tile).toEqual({ x: 10, y: 15 });
  });

  it('keeps the despawn timer at zero while being attacked, even when blocked', () => {
    const setup = combatSetup([splasher({ x: 15, y: 21 }), { tile: { x: 15, y: 16 } }], {
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 3 },
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 25; i++) advanceTick(state);

    expect(isNpcDespawned(state.npcs[0])).toBe(false);
    expect(state.npcs[0].unmovedTicks).toBe(0);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 15 });
  });

  it('only wanders again after the player leaves and it has stood still long enough', () => {
    const setup = combatSetup([{ ...splasher({ x: 15, y: 18 }), speed: 2 }], {
      rules: { moveChancePerTick: 1, shufflePids: false },
    });
    const state = createSimulation(setup, 1);
    advanceTick(state);
    setAttacksPaused(state, true);
    sendPlayerTo(state, 0, { x: 15, y: 30 });

    let lastMoveTickBeforeWander = 0;
    let firstWanderTick: number | null = null;
    for (let tick = 2; tick <= 30; tick++) {
      for (const event of advanceTick(state)) {
        if (event.type === 'wander-started') firstWanderTick ??= event.tick;
        if (event.type === 'npc-moved' && firstWanderTick === null) lastMoveTickBeforeWander = event.tick;
      }
    }

    expect(firstWanderTick).not.toBeNull();
    expect(firstWanderTick).toBeGreaterThanOrEqual(lastMoveTickBeforeWander + state.rules.postCombatIdleTicks);
  });
});

describe('doors and diagonal walls', () => {
  it('opens a closed door when a player walks through it', () => {
    const setup = baseSetup({
      doors: [{ x: 3, y: 1, side: 'east', open: false }],
      players: [{ tile: { x: 2, y: 1 }, route: [{ x: 5, y: 1 }] }],
    });
    const state = createSimulation(setup, 1);
    const doorKey = tileKey({ x: 3, y: 1 });
    expect(state.grid.doorsEast.get(doorKey)).toBe(false);

    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 3, y: 1 });
    expect(state.grid.doorsEast.get(doorKey)).toBe(false);

    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 4, y: 1 });
    expect(state.grid.doorsEast.get(doorKey)).toBe(true);
  });

  it('keeps an NPC behind a closed door and lets it through once a player has opened it', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 3, y: 1 }, wanderRange: 5 }],
      doors: [{ x: 3, y: 1, side: 'east', open: false }],
      players: [{ tile: { x: 6, y: 5 }, route: [{ x: 6, y: 1 }] }],
    });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 6, y: 1 };

    expect(advanceTick(state).map((event) => event.type)).toContain('npc-path-abandoned');
    expect(state.npcs[0].tile).toEqual({ x: 3, y: 1 });

    state.grid.doorsEast.set(tileKey({ x: 3, y: 1 }), true);
    state.npcs[0].destination = { x: 5, y: 1 };
    advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 4, y: 1 });
  });

  it('treats a diagonal wall tile as impassable', () => {
    const setup = baseSetup({ diagonalWalls: [{ x: 3, y: 1, orientation: 'slash' }] });
    const state = createSimulation(setup, 1);
    expect(state.grid.blockedTiles.has(tileKey({ x: 3, y: 1 }))).toBe(true);

    state.npcs[0].destination = { x: 6, y: 1 };
    const events = [...advanceTick(state), ...advanceTick(state), ...advanceTick(state)];
    expect(events.map((event) => event.type)).toContain('npc-path-abandoned');
    expect(state.npcs[0].tile).toEqual({ x: 2, y: 1 });
  });
});

describe('diagonal doors', () => {
  it('keeps an NPC out of a closed diagonal door tile but not an open one', () => {
    const closed = createSimulation(baseSetup({ diagonalDoors: [{ x: 3, y: 1, orientation: 'slash', open: false }] }), 1);
    closed.npcs[0].destination = { x: 6, y: 1 };
    const events = [...advanceTick(closed), ...advanceTick(closed)];
    expect(events.map((event) => event.type)).toContain('npc-path-abandoned');
    expect(closed.npcs[0].tile).toEqual({ x: 2, y: 1 });

    const open = createSimulation(baseSetup({ diagonalDoors: [{ x: 3, y: 1, orientation: 'slash', open: true }] }), 1);
    open.npcs[0].destination = { x: 4, y: 1 };
    for (let i = 0; i < 3; i++) advanceTick(open);
    expect(open.npcs[0].tile).toEqual({ x: 4, y: 1 });
  });

  it('is opened by a player stepping onto it', () => {
    const setup = baseSetup({
      diagonalDoors: [{ x: 3, y: 1, orientation: 'backslash', open: false }],
      players: [{ tile: { x: 2, y: 3 }, route: [{ x: 3, y: 3 }, { x: 3, y: 0 }] }],
    });
    const state = createSimulation(setup, 1);
    const doorKey = tileKey({ x: 3, y: 1 });
    expect(state.grid.diagonalDoors.get(doorKey)).toBe(false);

    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 3, y: 1 });
    expect(state.grid.diagonalDoors.get(doorKey)).toBe(true);
  });

  it('does not open when a player only passes the corner diagonally', () => {
    const setup = baseSetup({
      diagonalDoors: [{ x: 3, y: 1, orientation: 'slash', open: false }],
      players: [{ tile: { x: 2, y: 0 }, route: [{ x: 4, y: 2 }] }],
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(state.grid.diagonalDoors.get(tileKey({ x: 3, y: 1 }))).toBe(false);
  });
});

describe('player speed', () => {
  it('runs two tiles per tick by default and walks one when asked to', () => {
    const route = [{ x: 0, y: 8 }];
    const running = createSimulation({ blockedTiles: [], npcs: [{ spawn: { x: 9, y: 9 } }], players: [{ tile: { x: 0, y: 0 }, route }] }, 1);
    const walking = createSimulation(
      { blockedTiles: [], npcs: [{ spawn: { x: 9, y: 9 } }], players: [{ tile: { x: 0, y: 0 }, route, speed: 1 }] },
      1,
    );
    for (let i = 0; i < 3; i++) {
      advanceTick(running);
      advanceTick(walking);
    }
    expect(running.players[0].tile).toEqual({ x: 0, y: 6 });
    expect(walking.players[0].tile).toEqual({ x: 0, y: 3 });
  });

  it('sets and clears tile flags for both tiles crossed in a running step', () => {
    const state = createSimulation(
      { blockedTiles: [], npcs: [{ spawn: { x: 9, y: 9 } }], players: [{ tile: { x: 0, y: 0 }, route: [{ x: 0, y: 4 }] }] },
      1,
    );
    advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 0, y: 2 });
    expect(flagAt(state, 0, 0)).toBe(false);
    expect(flagAt(state, 0, 1)).toBe(false);
    expect(flagAt(state, 0, 2)).toBe(true);
  });
});

describe('NPC start tile', () => {
  it('starts away from its spawn and still wanders around the spawn', () => {
    const setup = baseSetup({ npcs: [{ spawn: { x: 10, y: 10 }, start: { x: 14, y: 12 }, wanderRange: 5 }] });
    const state = createSimulation(setup, 1);
    expect(state.npcs[0].tile).toEqual({ x: 14, y: 12 });
    expect(state.npcs[0].spawn).toEqual({ x: 10, y: 10 });
    expect(flagAt(state, 14, 12)).toBe(true);
    expect(flagAt(state, 10, 10)).toBe(false);
  });

  it('respawns at the spawn tile, not the start tile', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 10, y: 10 }, start: { x: 14, y: 12 }, respawnDelayTicks: 1 }],
      players: [{ tile: { x: 13, y: 12 } }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 1 },
    });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 8, y: 12 };
    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 10, y: 10 });
  });
});

describe('several NPCs', () => {
  it('moves each NPC around its own spawn with its own ranges', () => {
    const setup = baseSetup({
      npcs: [
        { spawn: { x: 0, y: 0 }, wanderRange: 1 },
        { spawn: { x: 40, y: 40 }, wanderRange: 6 },
      ],
      rules: { moveChancePerTick: 0.5, shufflePids: false },
    });
    const state = createSimulation(setup, 4);
    expect(state.npcs.map((npc) => npc.maxRange)).toEqual([3, 8]);
    for (let i = 0; i < 500; i++) {
      advanceTick(state);
      expect(Math.max(Math.abs(state.npcs[0].tile.x), Math.abs(state.npcs[0].tile.y))).toBeLessThanOrEqual(1);
      expect(Math.max(Math.abs(state.npcs[1].tile.x - 40), Math.abs(state.npcs[1].tile.y - 40))).toBeLessThanOrEqual(6);
    }
  });

  it('lets a splasher attack the NPC it targets only', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 0, y: 0 } }, { spawn: { x: 30, y: 0 } }],
      players: [{ tile: { x: 30, y: 6 }, attack: { npcIndex: 1, range: 10, intervalTicks: 5 } }],
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.npcs[0].lastAttackTick).toBeNull();
    expect(state.npcs[1].lastAttackTick).not.toBeNull();
  });
});

describe('walking around other entities', () => {
  it('slides along the next free step when a diagonal is occupied, and waits once none is left', () => {
    const setup = baseSetup({
      npcs: [
        { spawn: { x: -3, y: 0 }, wanderRange: 5, actions: [{ tick: 1, type: 'walk', to: { x: 1, y: -3 } }] },
        { spawn: { x: -1, y: -1 }, wanderRange: 0 },
        { spawn: { x: -1, y: -3 }, wanderRange: 0 },
      ],
      players: [{ tile: { x: -1, y: -2 } }],
    });
    const state = createSimulation(setup, 1);
    const walker = state.npcs[0];

    const tiles = Array.from({ length: 5 }, () => {
      advanceTick(state);
      return { ...walker.tile };
    });

    expect(tiles).toEqual([{ x: -2, y: -1 }, { x: -2, y: -2 }, { x: -2, y: -3 }, { x: -2, y: -3 }, { x: -2, y: -3 }]);
    expect(walker.destination).toEqual({ x: 1, y: -3 });
  });
});

describe('targeting a player', () => {
  const targeting = (overrides: Partial<SimulationSetup> = {}) =>
    baseSetup({
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3, targetPlayerId: 0 }],
      players: [{ tile: { x: 2, y: 0 } }],
      ...overrides,
    });

  it('chases the player and stands next to it without anyone attacking', () => {
    const state = createSimulation(targeting({ players: [{ tile: { x: 3, y: 2 } }] }), 1);
    for (let i = 0; i < 6; i++) advanceTick(state);

    const npc = state.npcs[0];
    expect(chebyshevDistance(npc.tile, state.players[0].tile)).toBe(1);
    expect(npc.combatMode).toBe('chasing');
    expect(isNpcInCombat(state, npc)).toBe(true);
  });

  it('follows the player as it moves', () => {
    const state = createSimulation(targeting({ players: [{ tile: { x: 2, y: 0 } }] }), 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    sendPlayerTo(state, 0, { x: 0, y: 4 });
    for (let i = 0; i < 8; i++) advanceTick(state);

    expect(chebyshevDistance(state.npcs[0].tile, state.players[0].tile)).toBeLessThanOrEqual(1);
    expect(state.players[0].tile).toEqual({ x: 0, y: 4 });
  });

  it('never despawns while it holds the player in range', () => {
    const setup = targeting({ rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 5 } });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 40; i++) advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(false);
  });

  it('ignores a player outside its aggression range instead of retreating', () => {
    const setup = targeting({
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1, targetPlayerId: 0 }],
      players: [{ tile: { x: 10, y: 0 } }],
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 20; i++) advanceTick(state);

    expect(state.npcs[0].combatMode).toBe('none');
    expect(state.npcs[0].tile).toEqual({ x: 0, y: 0 });
  });

  it('picks the chase back up when the player walks into range', () => {
    const setup = targeting({
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3, targetPlayerId: 0 }],
      players: [{ tile: { x: 10, y: 0 } }],
    });
    const state = createSimulation(setup, 1);
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('none');

    sendPlayerTo(state, 0, { x: 4, y: 0 });
    for (let i = 0; i < 8; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('chasing');
    expect(chebyshevDistance(state.npcs[0].tile, state.players[0].tile)).toBeLessThanOrEqual(1);
  });

  it('leaves NPCs without a target alone', () => {
    const state = createSimulation(targeting({ npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3 }] }), 1);
    for (let i = 0; i < 10; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('none');
    expect(state.npcs[0].tile).toEqual({ x: 0, y: 0 });
  });

  it('ignores a target that does not exist', () => {
    const state = createSimulation(targeting({ npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3, targetPlayerId: 9 }] }), 1);
    for (let i = 0; i < 10; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('none');
  });
});
