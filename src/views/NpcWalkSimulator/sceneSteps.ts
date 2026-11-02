export const MAX_STEPS = 50;
export const MAX_STEP_TEXT_LENGTH = 120;
export const MAX_STEP_TICK = 1_000_000;

export interface SceneStep {
  tick: number;
  text: string;
}

export function sortedSteps(steps: readonly SceneStep[]): SceneStep[] {
  return [...steps].sort((a, b) => a.tick - b.tick);
}

/** Index of the last step that has started by `tick`, or -1 before the first one. */
export function activeStepIndex(steps: readonly SceneStep[], tick: number): number {
  let active = -1;
  steps.forEach((step, index) => {
    if (step.tick <= tick) active = index;
  });
  return active;
}
