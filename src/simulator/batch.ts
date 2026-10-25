import { tileKey } from './grid';
import { deriveSeed } from './rng';
import { advanceTick, createSimulation, isNpcDespawned } from './simulation';
import type { SimulationSetup } from './simulation';
import { chebyshevDistance } from './tile';

export interface BatchOptions {
  runs: number;
  ticksPerRun: number;
  seed: number;
}

export interface BatchResult {
  visits: Map<number, number>;
  ticksSimulated: number;
  blockedTicks: number;
  despawns: number;
  maxDistanceFromSpawn: number;
}

export function runBatch(setup: SimulationSetup, options: BatchOptions): BatchResult {
  const result: BatchResult = {
    visits: new Map<number, number>(),
    ticksSimulated: 0,
    blockedTicks: 0,
    despawns: 0,
    maxDistanceFromSpawn: 0,
  };

  for (let run = 0; run < options.runs; run++) {
    const state = createSimulation(setup, deriveSeed(options.seed, run));
    for (let tick = 0; tick < options.ticksPerRun; tick++) {
      for (const event of advanceTick(state)) {
        if (event.type === 'npc-blocked') result.blockedTicks += 1;
        if (event.type === 'npc-despawned') result.despawns += 1;
      }
      result.ticksSimulated += 1;
      for (const npc of state.npcs) {
        if (isNpcDespawned(npc)) continue;
        const key = tileKey(npc.tile);
        result.visits.set(key, (result.visits.get(key) ?? 0) + 1);
        result.maxDistanceFromSpawn = Math.max(result.maxDistanceFromSpawn, chebyshevDistance(npc.tile, npc.spawn));
      }
    }
  }
  return result;
}
