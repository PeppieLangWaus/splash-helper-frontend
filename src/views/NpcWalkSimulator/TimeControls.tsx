import type { CSSProperties } from 'react';
import { colors } from '../../theme';
import { barStyle } from './barStyles';
import MaterialIcon from './MaterialIcon';

const PLAYBACK_SPEEDS = [0.25, 0.5, 1, 2, 5, 10, 25];
const THUMB_WIDTH = 6;

const keyHintStyle: CSSProperties = { fontSize: '0.62rem', color: colors.textFaint, whiteSpace: 'nowrap' };

function stepLeft(index: number): string {
  return `calc(${THUMB_WIDTH / 2}px + (100% - ${THUMB_WIDTH}px) * ${index / (PLAYBACK_SPEEDS.length - 1)})`;
}

interface TimeButtonProps {
  label: string;
  keys: string;
  icon: string;
  iconStyle?: CSSProperties;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}

function TimeButton({ label, keys, icon, iconStyle, disabled, pressed, onClick }: TimeButtonProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <button
        type="button"
        className="time-button"
        aria-label={label}
        aria-pressed={pressed}
        title={`${label}  ·  ${keys}`}
        disabled={disabled}
        onClick={onClick}
      >
        <MaterialIcon name={icon} size={22} style={iconStyle} />
      </button>
      <span style={keyHintStyle}>{keys}</span>
    </div>
  );
}

interface Props {
  isPlaying: boolean;
  tick: number;
  canStepBack: boolean;
  canStepToPreviousGuideStep: boolean;
  canStepToNextGuideStep: boolean;
  speed: number;
  roomy?: boolean;
  onTogglePlaying: () => void;
  onStep: () => void;
  onStepBack: () => void;
  onPreviousGuideStep: () => void;
  onNextGuideStep: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
}

export default function TimeControls({ isPlaying, tick, canStepBack, canStepToPreviousGuideStep, canStepToNextGuideStep, speed, roomy = false, onTogglePlaying, onStep, onStepBack, onPreviousGuideStep, onNextGuideStep, onReset, onSpeedChange }: Props) {
  const playIcon = isPlaying ? 'pause' : tick === 0 ? 'play_arrow' : 'resume';
  const playLabel = isPlaying ? 'Pause' : tick === 0 ? 'Play' : 'Resume';
  const speedIndex = Math.max(0, PLAYBACK_SPEEDS.indexOf(speed));
  return (
    <div style={{ ...barStyle, flexDirection: 'column', alignItems: 'center', gap: '0.45rem', padding: roomy ? '0.8rem 1.4rem 0.75rem' : '0.5rem 0.9rem 0.45rem' }} role="toolbar" aria-label="Time controls">
      <span
        title="Ticks since the start of the run (0.6 s each)"
        style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: colors.accentText }}
      >
        Tick {tick}
      </span>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: '0.7rem' }}>
        <TimeButton label="Previous step" keys="Ctrl + ←" icon="skip_previous" disabled={!canStepToPreviousGuideStep} onClick={onPreviousGuideStep} />
        <TimeButton label="Previous tick" keys="←" icon="step" iconStyle={{ transform: 'scaleX(-1)' }} disabled={!canStepBack} onClick={onStepBack} />
        <TimeButton label={playLabel} keys="Space" icon={playIcon} pressed={isPlaying} onClick={onTogglePlaying} />
        <TimeButton label="Next tick" keys="→" icon="step" onClick={onStep} />
        <TimeButton label="Next step" keys="Ctrl + →" icon="skip_next" disabled={!canStepToNextGuideStep} onClick={onNextGuideStep} />
        <TimeButton label="Reset" keys="Ctrl + Space" icon="restart_alt" onClick={onReset} />
      </div>
      <div style={{ position: 'relative', width: 240, paddingBottom: 26 }} title="Playback speed">
        <input
          className="speed-slider"
          type="range"
          aria-label="Playback speed"
          min={0}
          max={PLAYBACK_SPEEDS.length - 1}
          step={1}
          value={speedIndex}
          onChange={(event) => onSpeedChange(PLAYBACK_SPEEDS[Number(event.target.value)])}
        />
        {PLAYBACK_SPEEDS.map((option, index) => (
          <span key={option} style={{ position: 'absolute', top: 22, left: stepLeft(index), transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', pointerEvents: 'none' }}>
            <span style={{ width: 1, height: 5, background: colors.borderStrong }} />
            <span style={{ fontSize: '0.72rem', fontWeight: option === speed ? 700 : 400, color: option === speed ? colors.accentText : colors.textFaint }}>{option}×</span>
          </span>
        ))}
      </div>
    </div>
  );
}
