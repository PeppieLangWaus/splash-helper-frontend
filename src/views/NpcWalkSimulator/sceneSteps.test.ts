import { describe, expect, it } from 'vitest';
import { MAX_STEPS, MAX_STEP_TEXT_LENGTH, activeStepIndex, guideViewAtStep, nextStepTick, previousStepTick, sortedSteps, withStepAt } from './sceneSteps';

const steps = [
  { tick: 0, text: 'Aggro the knight' },
  { tick: 5, text: 'Walk away' },
  { tick: 9, text: 'Close the door' },
];

describe('activeStepIndex', () => {
  it('is -1 before the first step starts', () => {
    expect(activeStepIndex([{ tick: 3, text: 'Late' }], 2)).toBe(-1);
  });

  it('picks the last step that has started', () => {
    expect(activeStepIndex(steps, 0)).toBe(0);
    expect(activeStepIndex(steps, 5)).toBe(1);
    expect(activeStepIndex(steps, 100)).toBe(2);
  });
});

describe('nextStepTick', () => {
  it('is the start of the first step after the tick', () => {
    expect(nextStepTick(steps, 0)).toBe(5);
    expect(nextStepTick(steps, 5)).toBe(9);
    expect(nextStepTick(steps, 7)).toBe(9);
  });

  it('is null once the last step has started', () => {
    expect(nextStepTick(steps, 9)).toBeNull();
    expect(nextStepTick([], 0)).toBeNull();
  });
});

describe('previousStepTick', () => {
  it('goes back to the start of the current step when partway through it', () => {
    expect(previousStepTick(steps, 7)).toBe(5);
  });

  it('goes to the step before when exactly on a step start', () => {
    expect(previousStepTick(steps, 9)).toBe(5);
    expect(previousStepTick(steps, 5)).toBe(0);
  });

  it('is null at or before the first step', () => {
    expect(previousStepTick(steps, 0)).toBeNull();
    expect(previousStepTick([], 4)).toBeNull();
  });
});

describe('sortedSteps', () => {
  it('orders by start tick without changing the input', () => {
    const shuffled = [steps[2], steps[0], steps[1]];
    expect(sortedSteps(shuffled)).toEqual(steps);
    expect(shuffled[0]).toBe(steps[2]);
  });
});

describe('withStepAt', () => {
  it('inserts a step in tick order', () => {
    expect(withStepAt(steps, 7, 'Cast bind')).toEqual([steps[0], steps[1], { tick: 7, text: 'Cast bind' }, steps[2]]);
  });

  it('keeps the steps as they are when one already starts on that tick', () => {
    expect(withStepAt(steps, 5, 'Other')).toEqual(steps);
  });

  it('keeps the steps as they are at the step limit', () => {
    const full = Array.from({ length: MAX_STEPS }, (_, tick) => ({ tick, text: '' }));
    expect(withStepAt(full, MAX_STEPS + 1, 'One too many')).toEqual(full);
  });

  it('trims text to the step text limit', () => {
    expect(withStepAt([], 1, 'x'.repeat(MAX_STEP_TEXT_LENGTH + 5))[0].text).toHaveLength(MAX_STEP_TEXT_LENGTH);
  });
});

describe('guideViewAtStep', () => {
  const sceneView = { mode: 'fit' } as const;
  const fixed = { mode: 'static', bounds: { minX: 0, maxX: 4, minY: 0, maxY: 4 } } as const;
  const follow = { mode: 'follow', radius: 5, playerIndex: 0 } as const;

  it('uses the scene view before any step has started or when no step sets one', () => {
    expect(guideViewAtStep(steps, -1, sceneView)).toBe(sceneView);
    expect(guideViewAtStep(steps, 2, sceneView)).toBe(sceneView);
  });

  it('keeps the latest view that was set on this or an earlier step', () => {
    const viewed = [{ ...steps[0], view: fixed }, steps[1], { ...steps[2], view: follow }];
    expect(guideViewAtStep(viewed, 0, sceneView)).toBe(fixed);
    expect(guideViewAtStep(viewed, 1, sceneView)).toBe(fixed);
    expect(guideViewAtStep(viewed, 2, sceneView)).toBe(follow);
  });

  it('does not look at steps that have not started', () => {
    expect(guideViewAtStep([steps[0], { ...steps[1], view: fixed }], 0, sceneView)).toBe(sceneView);
  });
});
