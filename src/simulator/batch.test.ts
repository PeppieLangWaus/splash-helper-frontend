import { describe, expect, it } from 'vitest';
import { runBatch, summarizeTicks } from './batch';
import { tileKey } from './grid';
import type { SimulationSetup } from './simulation';

const openSetup = (overrides: Partial<SimulationSetup> = {}): SimulationSetup => ({
  blockedTiles: [],
  npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 3 }],
  players: [],
  rules: { moveChancePerTick: 0.5, shufflePids: false },
  ...overrides,
});

describe('summarizeTicks', () => {
  it('reports the mean, median and 90th percentile', () => {
    expect(summarizeTicks([5, 1, 9, 3, 7])).toEqual({ count: 5, mean: 5, median: 5, p90: 7 });
  });

  it('returns nothing for an empty list', () => {
    expect(summarizeTicks([])).toBeNull();
  });
});

describe('runBatch', () => {
  it('counts every tick the NPC is alive as a visit', () => {
    const result = runBatch(openSetup(), { runs: 10, ticksPerRun: 100, seed: 1 });
    expect(result.runs).toBe(10);
    expect(result.ticksSimulated).toBe(1000);
    expect(result.totalVisits).toBe(1000);
    expect([...result.visits.values()].reduce((sum, count) => sum + count, 0)).toBe(1000);
  });

  it('reports the tile it spent the most time on and how many different tiles it used', () => {
    const result = runBatch(openSetup(), { runs: 30, ticksPerRun: 200, seed: 2 });
    expect(result.distinctTiles).toBe(result.visits.size);
    expect(result.distinctTiles).toBeGreaterThan(10);
    expect(result.distinctTiles).toBeLessThanOrEqual(49);
    expect(result.mostVisited!.visits).toBe(Math.max(...result.visits.values()));
    expect(result.maxDistanceFromSpawn).toBeLessThanOrEqual(3);
  });

  it('measures how long a reachable target tile takes to reach', () => {
    const result = runBatch(openSetup(), { runs: 100, ticksPerRun: 300, seed: 3, targetTile: { x: 2, y: 1 } });
    expect(result.target!.runsReached).toBeGreaterThan(90);
    expect(result.target!.firstArrival!.count).toBe(result.target!.runsReached);
    expect(result.target!.firstArrival!.median).toBeGreaterThan(1);
    expect(result.target!.firstArrival!.p90).toBeGreaterThanOrEqual(result.target!.firstArrival!.median);
  });

  it('never reaches a target outside the wander range', () => {
    const result = runBatch(openSetup(), { runs: 20, ticksPerRun: 300, seed: 4, targetTile: { x: 20, y: 0 } });
    expect(result.target).toEqual({ tile: { x: 20, y: 0 }, runsReached: 0, firstArrival: null });
  });

  it('has no target result when no target is set', () => {
    expect(runBatch(openSetup(), { runs: 2, ticksPerRun: 10, seed: 5 }).target).toBeNull();
  });

  it('records when a hemmed-in NPC first despawns', () => {
    const neighbours = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ dx, dy }))).filter(({ dx, dy }) => dx !== 0 || dy !== 0);
    const setup = openSetup({
      npcs: [{ spawn: { x: 0, y: 0 }, wanderRange: 1 }],
      players: neighbours.map(({ dx, dy }) => ({ tile: { x: dx, y: dy } })),
      rules: { moveChancePerTick: 1, shufflePids: false, stuckDespawnTicks: 3 },
    });
    const result = runBatch(setup, { runs: 20, ticksPerRun: 60, seed: 6 });

    expect(result.runsWithDespawn).toBe(20);
    expect(result.firstDespawn!.mean).toBeGreaterThanOrEqual(4);
    expect(result.firstDespawn!.mean).toBeLessThan(15);
    expect(result.blockedTicks).toBeGreaterThan(0);
    expect(result.visits.get(tileKey({ x: 0, y: 0 }))).toBeGreaterThan(0);
  });

  it('counts ticks spent in combat when a splasher attacks', () => {
    const setup = openSetup({
      players: [{ tile: { x: 0, y: 6 }, attack: { npcIndex: 0, range: 10, intervalTicks: 5 } }],
    });
    const result = runBatch(setup, { runs: 5, ticksPerRun: 50, seed: 7 });
    expect(result.combatTicks).toBeGreaterThan(result.totalVisits * 0.5);
  });
});

describe('runBatch with several NPCs', () => {
  it('reports only the NPC it is asked about', () => {
    const setup = openSetup({
      npcs: [
        { spawn: { x: 0, y: 0 }, wanderRange: 2 },
        { spawn: { x: 100, y: 100 }, wanderRange: 2 },
      ],
    });
    const first = runBatch(setup, { runs: 10, ticksPerRun: 100, seed: 1, npcIndex: 0 });
    const second = runBatch(setup, { runs: 10, ticksPerRun: 100, seed: 1, npcIndex: 1 });

    expect(first.npcIndex).toBe(0);
    expect(second.npcIndex).toBe(1);
    expect(first.totalVisits).toBe(1000);
    expect(second.totalVisits).toBe(1000);
    expect([...first.visits.keys()].every((key) => key !== tileKey({ x: 100, y: 100 }))).toBe(true);
    expect(second.visits.get(tileKey({ x: 100, y: 100 }))).toBeGreaterThan(0);
    expect(first.visits.get(tileKey({ x: 100, y: 100 }))).toBeUndefined();
  });
});
