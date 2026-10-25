import { describe, expect, it } from 'vitest';
import { runBatch } from './batch';
import { tileIndex } from './grid';
import { advanceTick, createSimulation, isNpcDespawned, sendPlayerTo, setAttacksPaused } from './simulation';
import type { SimulationSetup } from './simulation';
import { chebyshevDistance } from './tile';

const baseSetup = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => ({
  width: 20,
  height: 20,
  blockedTiles: [],
  npcs: [{ spawn: { x: 1, y: 1 }, wanderRange: 5 }],
  players: [],
  rules: { moveChancePerTick: 0, shufflePids: false },
  ...overrides,
});

const flagAt = (state: ReturnType<typeof createSimulation>, x: number, y: number) =>
  state.grid.entityBlocked[tileIndex(state.grid, { x, y })];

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
    expect(state.npcs[0].blockedTicks).toBe(0);
  });
});

describe('tile blocking', () => {
  it('halts at an occupied tile but keeps the path', () => {
    const setup = baseSetup({ players: [{ tile: { x: 2, y: 1 } }] });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };

    const events = advanceTick(state);

    expect(events.map((event) => event.type)).toEqual(['npc-blocked']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
    expect(state.npcs[0].destination).toEqual({ x: 5, y: 1 });
    expect(state.npcs[0].blockedTicks).toBe(1);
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
  it('despawns after the stuck limit and respawns at the spawn tile after the delay', () => {
    const setup = baseSetup({
      npcs: [{ spawn: { x: 1, y: 1 }, respawnDelayTicks: 2 }],
      players: [{ tile: { x: 2, y: 1 } }],
      rules: { moveChancePerTick: 0, shufflePids: false, stuckDespawnTicks: 3 },
    });
    const state = createSimulation(setup, 1);
    state.npcs[0].destination = { x: 5, y: 1 };

    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(false);

    const fourth = advanceTick(state);
    expect(fourth.map((event) => event.type)).toContain('npc-despawned');
    expect(flagAt(state, 1, 1)).toBe(false);

    advanceTick(state);
    expect(isNpcDespawned(state.npcs[0])).toBe(true);

    const sixth = advanceTick(state);
    expect(sixth.map((event) => event.type)).toEqual(['npc-respawned']);
    expect(state.npcs[0].tile).toEqual({ x: 1, y: 1 });
    expect(state.npcs[0].destination).toBeNull();
    expect(state.npcs[0].blockedTicks).toBe(0);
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
      width: 30,
      height: 30,
      npcs: [{ spawn: { x: 15, y: 15 }, wanderRange: 5 }],
      rules: { moveChancePerTick: 0.26, shufflePids: false },
    });
    const result = runBatch(setup, { runs: 20, ticksPerRun: 400, seed: 1 });

    expect(result.ticksSimulated).toBe(8000);
    expect(result.visits.reduce((sum, count) => sum + count, 0)).toBe(8000);
    expect(result.maxDistanceFromSpawn).toBeLessThanOrEqual(5);
    const spawnIndex = 15 * result.width + 15;
    expect(result.visits[spawnIndex]).toBeGreaterThan(0);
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
      width: 30,
      height: 30,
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
    const state = createSimulation(combatSetup([splasher({ x: 15, y: 24 })]), 1);
    const firstTick = advanceTick(state);
    expect(firstTick.find((event) => event.type === 'npc-attacked')).toMatchObject({ fromOutsideAggression: true });

    for (let i = 0; i < 4; i++) advanceTick(state);
    expect(state.npcs[0].combatMode).toBe('retreating');
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 10 });

    for (let i = 0; i < 6; i++) advanceTick(state);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 8 });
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
    const state = createSimulation(combatSetup([splasher({ x: 24, y: 24 })]), 1);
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

  it('does not attack without line of sight', () => {
    const setup = combatSetup([splasher({ x: 15, y: 21 })], { walls: [{ x: 15, y: 18, side: 'north' }] });
    const state = createSimulation(setup, 1);
    const attackTicks: number[] = [];
    for (let i = 0; i < 12; i++) {
      for (const event of advanceTick(state)) if (event.type === 'npc-attacked') attackTicks.push(event.tick);
    }
    expect(attackTicks).toEqual([]);
    expect(state.npcs[0].combatMode).toBe('none');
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
    const farSetup = combatSetup([{ tile: { x: 35, y: 15 }, attack: longRange }], { width: 60 });
    const farState = createSimulation(farSetup, 1);
    for (let i = 0; i < 5; i++) advanceTick(farState);
    expect(farState.npcs[0].combatMode).toBe('retreating');
    expect(farState.npcs[0].tile).toEqual({ x: 15, y: 15 });

    const nearSetup = combatSetup([{ tile: { x: 32, y: 15 }, attack: longRange }], { width: 60 });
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
    expect(state.npcs[0].blockedTicks).toBe(0);
    expect(state.npcs[0].tile).toEqual({ x: 15, y: 15 });
  });

  it('only wanders again after combat ends and it has stood still long enough', () => {
    const setup = combatSetup([splasher({ x: 15, y: 18 })], {
      rules: { moveChancePerTick: 1, shufflePids: false },
    });
    const state = createSimulation(setup, 1);
    advanceTick(state);
    setAttacksPaused(state, true);

    const wanderStartTicks: number[] = [];
    for (let tick = 2; tick <= 14; tick++) {
      for (const event of advanceTick(state)) {
        if (event.type === 'wander-started') wanderStartTicks.push(event.tick);
      }
    }

    expect(state.npcs[0].lastMoveTick).toBeGreaterThanOrEqual(2);
    expect(wanderStartTicks.length).toBeGreaterThan(0);
    expect(Math.min(...wanderStartTicks)).toBe(10);
  });
});
