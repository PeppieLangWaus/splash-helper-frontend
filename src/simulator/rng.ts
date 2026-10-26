export type Rng = () => number;

export interface SeededRng extends Rng {
  getState(): number;
  setState(state: number): void;
}

export function createRng(seed: number): SeededRng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    getState: () => state,
    setState: (restored: number) => {
      state = restored >>> 0;
    },
  });
}

export function randomInt(rng: Rng, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

export function deriveSeed(seed: number, runIndex: number): number {
  return (seed + Math.imul(runIndex + 1, 0x9e3779b1)) >>> 0;
}
