import { describe, expect, it } from 'vitest';
import { activeStepIndex, sortedSteps } from './sceneSteps';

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

describe('sortedSteps', () => {
  it('orders by start tick without changing the input', () => {
    const shuffled = [steps[2], steps[0], steps[1]];
    expect(sortedSteps(shuffled)).toEqual(steps);
    expect(shuffled[0]).toBe(steps[2]);
  });
});
