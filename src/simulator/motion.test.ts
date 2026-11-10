import { describe, expect, it } from 'vitest';
import { headingAlongPath, npcModelPoint, playerModelPoint, pointAlongPath } from './motion';
import { advanceTick, createSimulation } from './simulation';
import type { SimulationSetup } from './simulation';

const setupOf = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => ({
  blockedTiles: [],
  npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 0 }],
  players: [],
  rules: { moveChancePerTick: 0, shufflePids: false },
  ...overrides,
});

describe('pointAlongPath', () => {
  it('stays on the only tile when nothing moved', () => {
    expect(pointAlongPath([{ x: 4, y: 7 }], 0.5)).toEqual({ x: 4, y: 7 });
  });

  it('slides from the first tile to the last across the tick', () => {
    const path = [{ x: 0, y: 0 }, { x: 1, y: 0 }];
    expect(pointAlongPath(path, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAlongPath(path, 0.25)).toEqual({ x: 0.25, y: 0 });
    expect(pointAlongPath(path, 1)).toEqual({ x: 1, y: 0 });
  });

  it('takes as long over a diagonal step as over a straight one', () => {
    const path = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    expect(pointAlongPath(path, 0.5)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('passes through the middle tile of a two-step run, half the tick per step', () => {
    const path = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }];
    expect(pointAlongPath(path, 0.5)).toEqual({ x: 1, y: 0 });
    expect(pointAlongPath(path, 0.75)).toEqual({ x: 1, y: 0.5 });
  });

  it('clamps progress to the ends of the path', () => {
    const path = [{ x: 0, y: 0 }, { x: 2, y: 0 }];
    expect(pointAlongPath(path, -1)).toEqual({ x: 0, y: 0 });
    expect(pointAlongPath(path, 3)).toEqual({ x: 2, y: 0 });
  });
});

describe('headingAlongPath', () => {
  const path = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 2 }];

  it('turns with each step: diagonal while crossing the diagonal part, then straight', () => {
    expect(headingAlongPath(path, 0.25)).toEqual({ dx: 1, dy: 1 });
    expect(headingAlongPath(path, 0.75)).toEqual({ dx: 0, dy: 1 });
    expect(headingAlongPath(path, 1)).toEqual({ dx: 0, dy: 1 });
  });

  it('has no heading without a step', () => {
    expect(headingAlongPath([{ x: 3, y: 3 }], 0.5)).toBeNull();
  });
});

describe('model positions in a running simulation', () => {
  it('has a running player pass over the tile between its start and its true tile', () => {
    const state = createSimulation(setupOf({ players: [{ tile: { x: 0, y: 0 }, speed: 2, route: [{ x: 5, y: 0 }] }] }), 1);
    advanceTick(state);
    const [player] = state.players;
    expect(player.tile).toEqual({ x: 2, y: 0 });
    expect(playerModelPoint(player, 0)).toEqual({ x: 0, y: 0 });
    expect(playerModelPoint(player, 0.5)).toEqual({ x: 1, y: 0 });
    expect(playerModelPoint(player, 1)).toEqual({ x: 2, y: 0 });
  });

  it('has a walking NPC trail its true tile by a tile at the start of the tick', () => {
    const state = createSimulation(setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, wanderRange: 5 }], rules: { moveChancePerTick: 1, shufflePids: false } }), 3);
    for (let tick = 0; tick < 20 && state.npcs[0].tilesThisTick.length < 2; tick++) advanceTick(state);
    const [npc] = state.npcs;
    expect(npc.tilesThisTick).toHaveLength(2);
    expect(npcModelPoint(npc, 0)).toEqual(npc.tilesThisTick[0]);
    expect(npcModelPoint(npc, 1)).toEqual(npc.tile);
  });

  it('forgets last tick\'s steps when an NPC stands still', () => {
    const state = createSimulation(setupOf({ rules: { moveChancePerTick: 0, shufflePids: false } }), 1);
    state.npcs[0].tilesThisTick = [{ x: 9, y: 10 }, { x: 10, y: 10 }];
    advanceTick(state);
    expect(state.npcs[0].tilesThisTick).toEqual([{ x: 10, y: 10 }]);
  });

  it('centres a large NPC\'s model on its footprint while its true tile stays the south-west corner', () => {
    const state = createSimulation(setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, size: 3, wanderRange: 0 }] }), 1);
    expect(npcModelPoint(state.npcs[0], 1)).toEqual({ x: 11, y: 11 });
    expect(state.npcs[0].tile).toEqual({ x: 10, y: 10 });
  });

  it('does not slide an NPC back across the map when it respawns', () => {
    const state = createSimulation(setupOf({ npcs: [{ spawn: { x: 10, y: 10 }, start: { x: 12, y: 10 }, wanderRange: 0, respawnDelayTicks: 1 }] }), 1);
    const [npc] = state.npcs;
    npc.respawnTick = 1;
    advanceTick(state);
    expect(npc.tile).toEqual({ x: 10, y: 10 });
    expect(npc.tilesThisTick).toEqual([{ x: 10, y: 10 }]);
  });
});
