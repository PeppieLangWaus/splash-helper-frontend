import { summarizeTicks } from './batch';
import type { TickSummary } from './batch';
import { deriveSeed } from './rng';
import { advanceTick, createSimulation } from './simulation';
import type { SimulationSetup } from './simulation';

export const RUN_UNTIL_DESPAWN_CEILING_TICKS = 300_000;

const TICKS_BETWEEN_CHECKPOINTS = 1024;
const DEFAULT_SLICE_MS = 20;

export interface DespawnTestOptions {
  runs: number;
  maxTicks: number;
  seed: number;
  npcIndex?: number;
}

export interface DespawnTestProgress {
  completedRuns: number;
  runs: number;
}

export interface DespawnTestControls {
  signal?: AbortSignal;
  onProgress?: (progress: DespawnTestProgress) => void;
  yieldToBrowser?: () => Promise<void>;
  sliceMs?: number;
}

export interface HistogramBin {
  fromTick: number;
  toTick: number;
  count: number;
}

export interface DespawnTestResult {
  npcIndex: number;
  seed: number;
  runs: number;
  requestedRuns: number;
  cancelled: boolean;
  maxTicks: number;
  despawnedRuns: number;
  survivedRuns: number;
  summary: TickSummary | null;
  fastest: number | null;
  slowest: number | null;
  histogram: HistogramBin[];
}

const HISTOGRAM_BINS = 12;

export function buildHistogram(sortedTicks: number[], maxBins = HISTOGRAM_BINS): HistogramBin[] {
  if (sortedTicks.length === 0) return [];
  const first = sortedTicks[0];
  const last = sortedTicks[sortedTicks.length - 1];
  const binWidth = Math.max(1, Math.ceil((last - first + 1) / maxBins));
  const binCount = Math.floor((last - first) / binWidth) + 1;
  const bins = Array.from({ length: binCount }, (_, index) => ({
    fromTick: first + index * binWidth,
    toTick: first + (index + 1) * binWidth - 1,
    count: 0,
  }));
  for (const ticks of sortedTicks) bins[Math.floor((ticks - first) / binWidth)].count += 1;
  return bins;
}

const waitForNextMacrotask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Hands control back to the browser whenever a slice of work has used up its time budget, so a long batch never freezes the page.
 * Resolves to false once the batch has been cancelled.
 */
function createCheckpoint({ signal, yieldToBrowser = waitForNextMacrotask, sliceMs = DEFAULT_SLICE_MS }: DespawnTestControls) {
  let sliceStart = performance.now();
  return async (): Promise<boolean> => {
    if (performance.now() - sliceStart >= sliceMs) {
      await yieldToBrowser();
      sliceStart = performance.now();
    }
    return !signal?.aborted;
  };
}

type RunOutcome = { kind: 'despawned'; tick: number } | { kind: 'survived' } | { kind: 'cancelled' };

async function despawnTickOfRun(
  setup: SimulationSetup,
  seed: number,
  npcIndex: number,
  maxTicks: number,
  checkpoint: () => Promise<boolean>,
): Promise<RunOutcome> {
  const state = createSimulation(setup, seed);
  for (let tick = 0; tick < maxTicks; tick++) {
    if (tick % TICKS_BETWEEN_CHECKPOINTS === 0 && !(await checkpoint())) return { kind: 'cancelled' };
    const despawned = advanceTick(state).some((event) => event.type === 'npc-despawned' && event.npcIndex === npcIndex);
    if (despawned) return { kind: 'despawned', tick: state.tick };
  }
  return { kind: 'survived' };
}

export async function runDespawnTest(
  setup: SimulationSetup,
  options: DespawnTestOptions,
  controls: DespawnTestControls = {},
): Promise<DespawnTestResult> {
  const npcIndex = options.npcIndex ?? 0;
  const checkpoint = createCheckpoint(controls);
  const despawnTicks: number[] = [];
  let completedRuns = 0;
  let cancelled = false;

  while (completedRuns < options.runs) {
    const outcome = await despawnTickOfRun(setup, deriveSeed(options.seed, completedRuns), npcIndex, options.maxTicks, checkpoint);
    if (outcome.kind === 'cancelled') {
      cancelled = true;
      break;
    }
    if (outcome.kind === 'despawned') despawnTicks.push(outcome.tick);
    completedRuns += 1;
    controls.onProgress?.({ completedRuns, runs: options.runs });
    if (!(await checkpoint())) {
      cancelled = completedRuns < options.runs;
      break;
    }
  }

  despawnTicks.sort((a, b) => a - b);
  return {
    npcIndex,
    seed: options.seed,
    runs: completedRuns,
    requestedRuns: options.runs,
    cancelled,
    maxTicks: options.maxTicks,
    despawnedRuns: despawnTicks.length,
    survivedRuns: completedRuns - despawnTicks.length,
    summary: summarizeTicks(despawnTicks),
    fastest: despawnTicks[0] ?? null,
    slowest: despawnTicks[despawnTicks.length - 1] ?? null,
    histogram: buildHistogram(despawnTicks),
  };
}
