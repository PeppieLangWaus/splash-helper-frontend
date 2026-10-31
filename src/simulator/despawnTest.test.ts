import { describe, expect, it } from 'vitest';
import { buildHistogram, runDespawnTest } from './despawnTest';
import type { SimulationSetup } from './simulation';

const hemmedInSetup = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => {
  const neighbours = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0);
  return {
    blockedTiles: [],
    npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1 }],
    players: neighbours.map(({ dx, dy }) => ({ tile: { x: dx, y: dy } })),
    rules: { moveChancePerTick: 1, shufflePids: false, stuckDespawnTicks: 5 },
    ...overrides,
  };
};

describe('buildHistogram', () => {
  it('returns nothing without samples', () => {
    expect(buildHistogram([])).toEqual([]);
  });

  it('uses a single bin when every sample is the same', () => {
    expect(buildHistogram([7, 7, 7])).toEqual([{ fromTick: 7, toTick: 7, count: 3 }]);
  });

  it('puts every sample in exactly one bin', () => {
    const samples = Array.from({ length: 100 }, (_, index) => 10 + index * 3);
    const bins = buildHistogram(samples, 5);
    expect(bins.reduce((total, bin) => total + bin.count, 0)).toBe(100);
    expect(bins.length).toBeLessThanOrEqual(5);
    expect(bins[0].fromTick).toBe(10);
    expect(bins[bins.length - 1].toTick).toBeGreaterThanOrEqual(samples[samples.length - 1]);
  });
});

describe('runDespawnTest', () => {
  it('measures the tick a boxed-in NPC despawns on, identically every run', async () => {
    const result = await runDespawnTest(hemmedInSetup(), { runs: 10, maxTicks: 100, seed: 1 });

    expect(result.despawnedRuns).toBe(10);
    expect(result.survivedRuns).toBe(0);
    expect(result.fastest).toBe(5);
    expect(result.slowest).toBe(5);
    expect(result.summary).toEqual({ count: 10, mean: 5, median: 5, p90: 5 });
    expect(result.histogram).toEqual([{ fromTick: 5, toTick: 5, count: 10 }]);
  });

  it('counts runs that outlast the limit as survivors', async () => {
    const result = await runDespawnTest(hemmedInSetup(), { runs: 4, maxTicks: 3, seed: 1 });
    expect(result.despawnedRuns).toBe(0);
    expect(result.survivedRuns).toBe(4);
    expect(result.summary).toBeNull();
    expect(result.fastest).toBeNull();
    expect(result.histogram).toEqual([]);
  });

  it('never despawns an NPC that is free to roam', async () => {
    const setup: SimulationSetup = {
      blockedTiles: [],
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3 }],
      players: [],
      rules: { moveChancePerTick: 0.5, shufflePids: false, stuckDespawnTicks: 100 },
    };
    expect((await runDespawnTest(setup, { runs: 10, maxTicks: 300, seed: 2 })).despawnedRuns).toBe(0);
  });

  it('spreads the despawn time when the stuck state depends on the random walk', async () => {
    const setup: SimulationSetup = {
      blockedTiles: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 0 }, { x: -1, y: 1 }, { x: -1, y: -1 }, { x: 0, y: 1 }],
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1 }],
      players: [],
      rules: { moveChancePerTick: 0.3, shufflePids: false, stuckDespawnTicks: 20 },
    };
    const result = await runDespawnTest(setup, { runs: 50, maxTicks: 500, seed: 3 });

    expect(result.despawnedRuns).toBe(50);
    expect(result.slowest!).toBeGreaterThan(result.fastest!);
    expect(result.fastest!).toBeGreaterThanOrEqual(20);
  });

  it('gives a different average for a different base seed, and the same one for the same seed', async () => {
    const setup: SimulationSetup = {
      blockedTiles: [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 0 }, { x: -1, y: 1 }, { x: -1, y: -1 }, { x: 0, y: 1 }],
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1 }],
      players: [],
      rules: { moveChancePerTick: 0.3, shufflePids: false, stuckDespawnTicks: 20 },
    };
    const first = await runDespawnTest(setup, { runs: 50, maxTicks: 500, seed: 10 });

    expect((await runDespawnTest(setup, { runs: 50, maxTicks: 500, seed: 10 }))).toEqual(first);
    expect((await runDespawnTest(setup, { runs: 50, maxTicks: 500, seed: 11 })).summary!.mean).not.toBe(first.summary!.mean);
    expect(first.seed).toBe(10);
  });

  it('reports progress after every finished run', async () => {
    const completed: number[] = [];
    await runDespawnTest(hemmedInSetup(), { runs: 3, maxTicks: 100, seed: 1 }, { onProgress: ({ completedRuns }) => completed.push(completedRuns) });
    expect(completed).toEqual([1, 2, 3]);
  });

  it('hands control back to the browser during a long run instead of blocking', async () => {
    const freeRoaming: SimulationSetup = { blockedTiles: [], npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3 }], players: [], rules: { shufflePids: false } };
    let yields = 0;
    const result = await runDespawnTest(
      freeRoaming,
      { runs: 1, maxTicks: 10_000, seed: 1 },
      { sliceMs: 0, yieldToBrowser: async () => { yields += 1; } },
    );
    expect(result.survivedRuns).toBe(1);
    expect(yields).toBeGreaterThanOrEqual(Math.floor(10_000 / 1024));
  });

  it('stops mid-run when cancelled and keeps the runs that finished', async () => {
    const controller = new AbortController();
    const result = await runDespawnTest(
      hemmedInSetup(),
      { runs: 50, maxTicks: 100, seed: 1 },
      { sliceMs: 0, signal: controller.signal, onProgress: ({ completedRuns }) => completedRuns === 4 && controller.abort() },
    );
    expect(result.cancelled).toBe(true);
    expect(result.runs).toBe(4);
    expect(result.requestedRuns).toBe(50);
    expect(result.despawnedRuns).toBe(4);
    expect(result.survivedRuns).toBe(0);
  });

  it('does not run at all when already cancelled', async () => {
    const result = await runDespawnTest(hemmedInSetup(), { runs: 5, maxTicks: 100, seed: 1 }, { signal: AbortSignal.abort() });
    expect(result.cancelled).toBe(true);
    expect(result.runs).toBe(0);
    expect(result.summary).toBeNull();
  });

  it('is not marked cancelled when it finishes every run', async () => {
    const result = await runDespawnTest(hemmedInSetup(), { runs: 3, maxTicks: 100, seed: 1 });
    expect(result.cancelled).toBe(false);
    expect(result.runs).toBe(3);
    expect(result.requestedRuns).toBe(3);
  });

  it('reports only the NPC it is asked about', async () => {
    const setup = hemmedInSetup({ npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1 }, { spawn: { x: 50, y: 50 }, wanderRange: 0 }] });
    expect((await runDespawnTest(setup, { runs: 3, maxTicks: 50, seed: 1, npcIndex: 1 })).despawnedRuns).toBe(0);
    expect((await runDespawnTest(setup, { runs: 3, maxTicks: 50, seed: 1, npcIndex: 0 })).despawnedRuns).toBe(3);
  });
});
