import { describe, expect, it } from 'vitest';
import { advanceTick, createSimulation, restoreSimulation, sendPlayerTo, snapshotSimulation } from './simulation';
import type { SimulationSetup } from './simulation';

const setup: SimulationSetup = {
  blockedTiles: [{ x: 3, y: 3 }],
  walls: [{ x: 2, y: 2, side: 'north' }],
  npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 6 }],
  players: [{ tile: { x: 8, y: 0 }, speed: 2, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } }],
  rules: { moveChancePerTick: 0.6 },
};

function run(state: ReturnType<typeof createSimulation>, ticks: number) {
  return Array.from({ length: ticks }, () => {
    const events = advanceTick(state);
    return { tick: state.tick, npcs: state.npcs.map((npc) => npc.tile), players: state.players.map((player) => player.tile), events };
  });
}

describe('simulation snapshots', () => {
  it('replays the same ticks after restoring an earlier snapshot', () => {
    const state = createSimulation(setup, 42);
    run(state, 10);
    const snapshot = snapshotSimulation(state);
    const original = run(state, 40);

    const restored = restoreSimulation(snapshot);
    expect(restored.tick).toBe(10);
    expect(run(restored, 40)).toEqual(original);
  });

  it('keeps the snapshot unchanged while the live state moves on', () => {
    const state = createSimulation(setup, 7);
    run(state, 5);
    const snapshot = snapshotSimulation(state);
    run(state, 20);
    expect(snapshot.state.tick).toBe(5);
    expect(restoreSimulation(snapshot).tick).toBe(5);
  });

  it('captures changes made between ticks, like a clicked route', () => {
    const state = createSimulation(setup, 3);
    run(state, 3);
    sendPlayerTo(state, 0, { x: 8, y: 6 });
    const snapshot = snapshotSimulation(state);
    expect(restoreSimulation(snapshot).players[0].route.length).toBeGreaterThan(0);
  });
});
