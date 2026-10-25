import type { CSSProperties } from 'react';
import { colors } from '../../theme';
import { EDITOR_TOOLS } from './editorTools';
import type { EditorTool } from './editorTools';
import { buttonStyle, smallInputStyle } from './uiStyles';

const PLAYBACK_SPEEDS = [1, 2, 5, 10, 25];

const dividerStyle: CSSProperties = { width: 1, alignSelf: 'stretch', background: colors.borderStrong };

interface Props {
  tool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  isPlaying: boolean;
  onTogglePlaying: () => void;
  onStep: () => void;
  onReset: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  onFitView: () => void;
}

export default function BottomBar({
  tool,
  onToolChange,
  isPlaying,
  onTogglePlaying,
  onStep,
  onReset,
  speed,
  onSpeedChange,
  onFitView,
}: Props) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 12,
        right: 76,
        bottom: 12,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          pointerEvents: 'auto',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.5rem 0.65rem',
          background: colors.panel,
          border: `1px solid ${colors.borderStrong}`,
          borderRadius: 14,
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
        }}
      >
        {EDITOR_TOOLS.map((entry) => (
          <button key={entry.tool} type="button" style={buttonStyle(tool === entry.tool)} onClick={() => onToolChange(entry.tool)}>
            {entry.label}
          </button>
        ))}
        <span style={dividerStyle} />
        <button type="button" style={buttonStyle(isPlaying)} onClick={onTogglePlaying}>
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button type="button" style={buttonStyle(false)} onClick={onStep}>
          Step
        </button>
        <button type="button" style={buttonStyle(false)} onClick={onReset}>
          Reset
        </button>
        <select
          aria-label="Playback speed"
          style={{ ...smallInputStyle, width: 'auto' }}
          value={speed}
          onChange={(event) => onSpeedChange(Number(event.target.value))}
        >
          {PLAYBACK_SPEEDS.map((option) => (
            <option key={option} value={option}>
              {option}× speed
            </option>
          ))}
        </select>
        <button type="button" style={buttonStyle(false)} onClick={onFitView}>
          Fit view
        </button>
      </div>
    </div>
  );
}
