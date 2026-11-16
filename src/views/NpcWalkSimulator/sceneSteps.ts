import type { GuideView } from './guideView';

export const MAX_STEPS = 50;
export const MAX_STEP_TEXT_LENGTH = 200;
export const MAX_STEP_TICK = 1_000_000;

export interface SceneStep {
  tick: number;
  text: string;
  /** Where the view-only camera looks from this step on; without one the previous step's view carries on. */
  view?: GuideView;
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

/** Start tick of the first step after `tick`, or null when none is left. */
export function nextStepTick(steps: readonly SceneStep[], tick: number): number | null {
  const upcoming = steps.filter((step) => step.tick > tick).map((step) => step.tick);
  return upcoming.length > 0 ? Math.min(...upcoming) : null;
}

/** Start tick of the last step before `tick` — the current step's own start when partway through it — or null when none is earlier. */
export function previousStepTick(steps: readonly SceneStep[], tick: number): number | null {
  const earlier = steps.filter((step) => step.tick < tick).map((step) => step.tick);
  return earlier.length > 0 ? Math.max(...earlier) : null;
}

/** Adds a step at `tick` unless one already starts there or the step limit is reached. */
export function withStepAt(steps: readonly SceneStep[], tick: number, text: string): SceneStep[] {
  if (steps.length >= MAX_STEPS || steps.some((step) => step.tick === tick)) return [...steps];
  return sortedSteps([...steps, { tick, text: text.slice(0, MAX_STEP_TEXT_LENGTH) }]);
}

/** The view the camera should have while step `activeIndex` is active: the latest view set on that step or an earlier one, else `sceneView`. */
export function guideViewAtStep(steps: readonly SceneStep[], activeIndex: number, sceneView: GuideView): GuideView {
  for (let index = Math.min(activeIndex, steps.length - 1); index >= 0; index--) {
    const view = steps[index].view;
    if (view) return view;
  }
  return sceneView;
}
