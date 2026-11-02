import type { CSSProperties } from 'react';
import { colors, fontSerif } from '../../theme';
import { barStyle } from './barStyles';
import type { SceneStep } from './sceneSteps';

const ROW_HEIGHT = 44;
const VISIBLE_ROWS_EACH_SIDE = 2;
const TILT_DEGREES_PER_ROW = 24;

interface Props {
  steps: readonly SceneStep[];
  activeIndex: number;
  onSelectStep: (step: SceneStep) => void;
}

function rowStyle(offset: number): CSSProperties {
  const distance = Math.abs(offset);
  return {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: ROW_HEIGHT,
    marginTop: -ROW_HEIGHT / 2,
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
    opacity: distance > VISIBLE_ROWS_EACH_SIDE ? 0 : Math.max(0.2, 1 - distance * 0.32),
    pointerEvents: distance > VISIBLE_ROWS_EACH_SIDE ? 'none' : 'auto',
    transform: `translateY(${offset * ROW_HEIGHT}px) rotateX(${-offset * TILT_DEGREES_PER_ROW}deg) scale(${1 - Math.min(distance, 3) * 0.05})`,
    transition: 'transform 0.25s ease, opacity 0.25s ease',
  };
}

/** A single-column drum picker showing which guide step the run is on; clicking a step jumps to where it starts. */
export default function StepPicker({ steps, activeIndex, onSelectStep }: Props) {
  return (
    <div
      role="listbox"
      aria-label="Guide steps"
      style={{
        ...barStyle,
        position: 'relative',
        width: 300,
        height: ROW_HEIGHT * (VISIBLE_ROWS_EACH_SIDE * 2 + 1),
        padding: 0,
        overflow: 'hidden',
        perspective: 500,
        display: 'block',
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          left: 6,
          right: 6,
          top: '50%',
          height: ROW_HEIGHT,
          marginTop: -ROW_HEIGHT / 2,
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
          style={rowStyle(index - activeIndex)}
          onClick={() => onSelectStep(step)}
        >
          <span style={{ width: 24, flexShrink: 0, color: colors.accentText, fontVariantNumeric: 'tabular-nums' }}>{index + 1}.</span>
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{step.text || 'Untitled step'}</span>
        </button>
      ))}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background: `linear-gradient(${colors.panel} 0%, transparent 18%, transparent 82%, ${colors.panel} 100%)`,
        }}
      />
    </div>
  );
}
