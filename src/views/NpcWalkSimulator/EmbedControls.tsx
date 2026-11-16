import type { CSSProperties } from 'react';
import { colors } from '../../theme';
import { barStyle } from './barStyles';
import MaterialIcon from './MaterialIcon';
import StepText from './StepText';

interface ControlButtonProps {
  label: string;
  icon: string;
  iconStyle?: CSSProperties;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
}

function ControlButton({ label, icon, iconStyle, disabled, pressed, onClick }: ControlButtonProps) {
  return (
    <button type="button" className="time-button" aria-label={label} aria-pressed={pressed} title={label} disabled={disabled} onClick={onClick}>
      <MaterialIcon name={icon} size={22} style={iconStyle} />
    </button>
  );
}

interface Props {
  isPlaying: boolean;
  tick: number;
  activeStep: { number: number; text: string } | null;
  canStepBack: boolean;
  canStepToPreviousGuideStep: boolean;
  canStepToNextGuideStep: boolean;
  onTogglePlaying: () => void;
  onStep: () => void;
  onStepBack: () => void;
  onPreviousGuideStep: () => void;
  onNextGuideStep: () => void;
  onReset: () => void;
}

/** The small control bar for a scene embedded in a guide: playback buttons and the current guide step, nothing else. */
export default function EmbedControls({
  isPlaying,
  tick,
  activeStep,
  canStepBack,
  canStepToPreviousGuideStep,
  canStepToNextGuideStep,
  onTogglePlaying,
  onStep,
  onStepBack,
  onPreviousGuideStep,
  onNextGuideStep,
  onReset,
}: Props) {
  const playLabel = isPlaying ? 'Pause' : tick === 0 ? 'Play' : 'Resume';
  const playIcon = isPlaying ? 'pause' : tick === 0 ? 'play_arrow' : 'resume';
  return (
    <div style={{ ...barStyle, flexDirection: 'column', gap: '0.6rem', padding: '0.75rem 0.8rem', maxWidth: 'calc(100% - 24px)' }} role="toolbar" aria-label="Time controls">
      {activeStep && (
        <span style={{ maxWidth: '100%', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.85rem', color: colors.textFaint }}>
          <strong style={{ color: colors.accentText }}>{activeStep.number}.</strong> {activeStep.text ? <StepText text={activeStep.text} /> : 'Untitled step'}
        </span>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <ControlButton label="Previous step" icon="skip_previous" disabled={!canStepToPreviousGuideStep} onClick={onPreviousGuideStep} />
        <ControlButton label="Previous tick" icon="step" iconStyle={{ transform: 'scaleX(-1)' }} disabled={!canStepBack} onClick={onStepBack} />
        <ControlButton label={playLabel} icon={playIcon} pressed={isPlaying} onClick={onTogglePlaying} />
        <ControlButton label="Next tick" icon="step" onClick={onStep} />
        <ControlButton label="Next step" icon="skip_next" disabled={!canStepToNextGuideStep} onClick={onNextGuideStep} />
        <ControlButton label="Reset" icon="restart_alt" onClick={onReset} />
        <span title="Ticks since the start of the run (0.6 s each)" style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: colors.accentText, fontSize: '0.85rem' }}>
          Tick {tick}
        </span>
      </div>
    </div>
  );
}
