import { tileFromKey, tileKey } from './grid';
import { deriveSeed } from './rng';
import { advanceTick, createSimulation, isNpcDespawned, isNpcInCombat } from './simulation';
import type { SimulationSetup } from './simulation';
import { chebyshevDistance, sameTile } from './tile';
import type { Tile } from './tile';

export interface BatchOptions {
  runs: number;
  ticksPerRun: number;
  seed: number;
  targetTile?: Tile | null;
  npcIndex?: number;
}

export interface TickSummary {
  count: number;
  mean: number;
  median: number;
  p90: number;
}

export interface TargetResult {
  tile: Tile;
  runsReached: number;
  firstArrival: TickSummary | null;
}

export interface BatchResult {
  npcIndex: number;
  visits: Map<number, number>;
  runs: number;
  ticksSimulated: number;
  totalVisits: number;
  blockedTicks: number;
  combatTicks: number;
  despawns: number;
  runsWithDespawn: number;
  firstDespawn: TickSummary | null;
  target: TargetResult | null;
  distinctTiles: number;
  mostVisited: { tile: Tile; visits: number } | null;
  maxDistanceFromSpawn: number;
}

export function summarizeTicks(values: number[]): TickSummary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((total, value) => total + value, 0);
  return {
    count: sorted.length,
    mean: sum / sorted.length,
    median: sorted[Math.floor((sorted.length - 1) / 2)],
    p90: sorted[Math.floor((sorted.length - 1) * 0.9)],
  };
}

function findMostVisited(visits: Map<number, number>): BatchResult['mostVisited'] {
  let bestKey: number | null = null;
  let bestVisits = 0;
  for (const [key, count] of visits) {
    if (count > bestVisits) {
      bestKey = key;
      bestVisits = count;
    }
  }
  return bestKey === null ? null : { tile: tileFromKey(bestKey), visits: bestVisits };
}

export function runBatch(setup: SimulationSetup, options: BatchOptions): BatchResult {
  const target = options.targetTile ?? null;
  const reportedNpc = options.npcIndex ?? 0;
  const visits = new Map<number, number>();
  const firstDespawnTicks: number[] = [];
  const firstArrivalTicks: number[] = [];
  let ticksSimulated = 0;
  let totalVisits = 0;
  let blockedTicks = 0;
  let combatTicks = 0;
  let despawns = 0;
  let maxDistanceFromSpawn = 0;

  for (let run = 0; run < options.runs; run++) {
    const state = createSimulation(setup, deriveSeed(options.seed, run));
    let firstDespawnTick: number | null = null;
    let firstArrivalTick: number | null = null;

    for (let tick = 0; tick < options.ticksPerRun; tick++) {
      for (const event of advanceTick(state)) {
        if (event.type === 'npc-blocked' && event.npcIndex === reportedNpc) blockedTicks += 1;
        if (event.type === 'npc-despawned' && event.npcIndex === reportedNpc) {
          despawns += 1;
          firstDespawnTick ??= state.tick;
        }
      }
      ticksSimulated += 1;
      for (const npc of state.npcs) {
        if (npc.index !== reportedNpc || isNpcDespawned(npc)) continue;
        const key = tileKey(npc.tile);
        visits.set(key, (visits.get(key) ?? 0) + 1);
        totalVisits += 1;
        if (isNpcInCombat(state, npc)) combatTicks += 1;
        maxDistanceFromSpawn = Math.max(maxDistanceFromSpawn, chebyshevDistance(npc.tile, npc.spawn));
        if (target && firstArrivalTick === null && sameTile(npc.tile, target)) firstArrivalTick = state.tick;
      }
    }

    if (firstDespawnTick !== null) firstDespawnTicks.push(firstDespawnTick);
    if (firstArrivalTick !== null) firstArrivalTicks.push(firstArrivalTick);
  }

  return {
    npcIndex: reportedNpc,
    visits,
    runs: options.runs,
    ticksSimulated,
    totalVisits,
    blockedTicks,
    combatTicks,
    despawns,
    runsWithDespawn: firstDespawnTicks.length,
    firstDespawn: summarizeTicks(firstDespawnTicks),
    target: target
      ? { tile: target, runsReached: firstArrivalTicks.length, firstArrival: summarizeTicks(firstArrivalTicks) }
      : null,
    distinctTiles: visits.size,
    mostVisited: findMostVisited(visits),
    maxDistanceFromSpawn,
  };
}
