import { describe, expect, it } from 'vitest';
import { DEFAULT_FACING, npcFacing, playerFacing } from './facing';
import { advanceTick, createSimulation } from './simulation';
import type { SimulationSetup } from './simulation';

const setupOf = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => ({
  blockedTiles: [],
  npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 0 }],
  rules: { moveChancePerTick: 0, shufflePids: false },
  ...overrides,
  players: (overrides.players ?? []).map((player) => ({ speed: 1, ...player })),
});

describe('player facing', () => {
  it('faces south until it has somewhere to go', () => {
    const state = createSimulation(setupOf({ players: [{ tile: { x: 0, y: 0 } }] }), 1);
    expect(playerFacing(state, state.players[0])).toEqual(DEFAULT_FACING);
  });

  it('faces the next step of its route, and keeps the heading once it stops', () => {
    const state = createSimulation(setupOf({ players: [{ tile: { x: 0, y: 0 }, route: [{ x: 3, y: 0 }] }] }), 1);
    expect(playerFacing(state, state.players[0])).toEqual({ dx: 1, dy: 0 });
    for (let i = 0; i < 3; i++) advanceTick(state);
    expect(state.players[0].tile).toEqual({ x: 3, y: 0 });
    expect(playerFacing(state, state.players[0])).toEqual({ dx: 1, dy: 0 });
  });

  it('faces a targeted NPC instead of its path', () => {
    const state = createSimulation(
      setupOf({ players: [{ tile: { x: 10, y: 0 }, route: [{ x: 0, y: 0 }], attack: { npcIndex: 0, range: 10, intervalTicks: 5 } }] }),
      1,
    );
    expect(playerFacing(state, state.players[0])).toEqual({ dx: 0, dy: 10 });
  });

  it('faces the middle of a large NPC it targets', () => {
    const state = createSimulation(
      setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, size: 3, wanderRange: 0 }], players: [{ tile: { x: 11, y: 0 }, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } }] }),
      1,
    );
    expect(playerFacing(state, state.players[0])).toEqual({ dx: 0, dy: 11 });
  });

  it('faces a door it is about to use', () => {
    const state = createSimulation(setupOf({ players: [{ tile: { x: 0, y: 0 } }] }), 1);
    state.players[0].pendingDoor = { target: { kind: 'edge', door: { x: 0, y: 0, side: 'north' } }, open: true, startedTick: 0 };
    expect(playerFacing(state, state.players[0])).toEqual({ dx: 0, dy: 0.5 });
  });

  it('keeps facing where its target was after the target is gone', () => {
    const state = createSimulation(
      setupOf({ players: [{ tile: { x: 0, y: 10 }, attack: { npcIndex: 0, range: 20, intervalTicks: 5 } }] }),
      1,
    );
    advanceTick(state);
    const { tile } = state.npcs[0];
    state.players[0].attack = null;
    expect(playerFacing(state, state.players[0])).toEqual({ dx: tile.x, dy: 0 });
  });
});

describe('npc facing', () => {
  it('faces its target player from the start', () => {
    const state = createSimulation(setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 0, targetPlayerId: 0 }], players: [{ tile: { x: 10, y: 4 } }] }), 1);
    expect(npcFacing(state, state.npcs[0], undefined)).toEqual({ dx: 0, dy: -6 });
  });

  it('faces the next step it will walk, then the way it last moved', () => {
    const state = createSimulation(setupOf(), 1);
    const npc = state.npcs[0];
    expect(npcFacing(state, npc, { x: 11, y: 11 })).toEqual({ dx: 1, dy: 1 });
    npc.facing = { dx: -1, dy: 0 };
    expect(npcFacing(state, npc, undefined)).toEqual({ dx: -1, dy: 0 });
  });

  it('records the heading of each step it takes', () => {
    const setup = setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 3 }], rules: { moveChancePerTick: 1, shufflePids: false } });
    const state = createSimulation(setup, 3);
    const npc = state.npcs[0];
    let previous = npc.tile;
    for (let i = 0; i < 50; i++) {
      advanceTick(state);
      if (npc.tile.x === previous.x && npc.tile.y === previous.y) continue;
      expect(npc.facing).toEqual({ dx: Math.sign(npc.tile.x - previous.x), dy: Math.sign(npc.tile.y - previous.y) });
      previous = npc.tile;
    }
  });
});
