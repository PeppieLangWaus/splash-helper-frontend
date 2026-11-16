import type { CSSProperties } from 'react';
import { colors, fontSerif } from '../../theme';
import type { SceneStep } from './sceneSteps';
import StepText from './StepText';

const ROW_HEIGHT = 44;
const PAST_ROWS_SHOWN = 2;
const UPCOMING_ROWS_SHOWN = 3;
const TILT_DEGREES_PER_ROW = 13;
const FADE_MASK = 'linear-gradient(transparent 0%, #000 14%, #000 86%, transparent 100%)';

const VISIBLE_SLOTS = PAST_ROWS_SHOWN + 1 + UPCOMING_ROWS_SHOWN;

export const STEP_PICKER_HEIGHT = ROW_HEIGHT * VISIBLE_SLOTS;

/** Rows start this far down so the highlight's resting row lands on the picker's vertical middle. */
const ROWS_TOP_OFFSET = (STEP_PICKER_HEIGHT - ROW_HEIGHT) / 2 - PAST_ROWS_SHOWN * ROW_HEIGHT;

function slotTop(slot: number): number {
  return ROWS_TOP_OFFSET + slot * ROW_HEIGHT;
}

interface Props {
  steps: readonly SceneStep[];
  activeIndex: number;
  onSelectStep: (step: SceneStep) => void;
}

function rowStyle(offset: number, slot: number, tilted: boolean): CSSProperties {
  const distance = Math.abs(offset);
  const isShown = slot >= 0 && slot < VISIBLE_SLOTS;
  const tilt = tilted ? -offset * TILT_DEGREES_PER_ROW : 0;
  return {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: ROW_HEIGHT,
    display: 'flex',
    alignItems: 'center',
    gap: '0.6rem',
    padding: '0 0.9rem',
    background: 'none',
    border: 'none',
    textAlign: 'left',
    cursor: 'pointer',
    fontFamily: fontSerif,
    fontSize: '0.92rem',
    fontWeight: distance === 0 ? 700 : 400,
    color: distance === 0 ? colors.text : colors.textMuted,
    opacity: isShown ? Math.max(0.3, 1 - distance * 0.17) : 0,
    pointerEvents: isShown ? 'auto' : 'none',
    transform: `translateY(${slotTop(slot)}px) rotateX(${tilt}deg) scale(${1 - Math.min(distance, 3) * 0.05})`,
    transition: 'transform 0.25s ease, opacity 0.25s ease',
  };
}

/**
 * A single-column picker showing which guide step the run is on; clicking a step jumps to where it starts.
 * The highlight walks down from the top until it reaches the vertical middle, then the list scrolls past it with a drum tilt.
 */
export default function StepPicker({ steps, activeIndex: runIndex, onSelectStep }: Props) {
  const activeIndex = Math.max(0, runIndex);
  const scrolledRows = Math.max(0, activeIndex - PAST_ROWS_SHOWN);
  const highlightSlot = activeIndex - scrolledRows;
  const isScrolling = scrolledRows > 0;
  return (
    <div
      role="listbox"
      aria-label="Guide steps"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 380,
        height: STEP_PICKER_HEIGHT,
        maxHeight: '100%',
        flexShrink: 1,
        overflow: 'hidden',
        perspective: 500,
        perspectiveOrigin: `50% ${slotTop(highlightSlot) + ROW_HEIGHT / 2}px`,
        maskImage: FADE_MASK,
        WebkitMaskImage: FADE_MASK,
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 6,
          right: 6,
          top: 0,
          height: ROW_HEIGHT,
          transform: `translateY(${slotTop(highlightSlot)}px)`,
          transition: 'transform 0.25s ease',
          background: colors.accentSoft,
          border: `1px solid ${colors.accent}`,
          borderRadius: 8,
          pointerEvents: 'none',
        }}
      />
      {steps.map((step, index) => (
        <button
          key={`${step.tick}:${index}`}
          type="button"
          role="option"
          aria-selected={index === activeIndex}
          title={`Starts at tick ${step.tick}`}
          style={rowStyle(index - activeIndex, index - scrolledRows, isScrolling)}
          onClick={() => onSelectStep(step)}
        >
          <span style={{ width: 24, flexShrink: 0, color: colors.accentText, fontVariantNumeric: 'tabular-nums' }}>{index + 1}.</span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{step.text ? <StepText text={step.text} /> : 'Untitled step'}</span>
        </button>
      ))}
    </div>
  );
}
