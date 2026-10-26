import type { CSSProperties } from 'react';
import type { DiagonalSwing, DoorSwing } from '../../simulator/grid';
import { colors } from '../../theme';
import { EDITOR_TOOLS } from './editorTools';
import type { EditorTool } from './editorTools';

export type WallHeight = 'full' | 'low';
export type DoorSwingChoice = Required<DoorSwing>;
import { buttonStyle, smallInputStyle } from './uiStyles';

const DIAGONAL_SWINGS: ReadonlyArray<{ swing: DiagonalSwing; arrow: string; label: string }> = [
  { swing: 'down', arrow: '↓', label: 'down' },
  { swing: 'left', arrow: '←', label: 'left' },
  { swing: 'up', arrow: '↑', label: 'up' },
  { swing: 'right', arrow: '→', label: 'right' },
];

const PLAYBACK_SPEEDS = [1, 2, 5, 10, 25];

const dividerStyle: CSSProperties = { width: 1, alignSelf: 'stretch', background: colors.borderStrong };

interface Props {
  tool: EditorTool;
  onToolChange: (tool: EditorTool) => void;
  isPlaying: boolean;
  onTogglePlaying: () => void;
  onStep: () => void;
  onStepBack: () => void;
  canStepBack: boolean;
  tick: number;
  onReset: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  onFitView: () => void;
  wallHeight: WallHeight;
  onWallHeightChange: (height: WallHeight) => void;
  doorSwing: DoorSwingChoice;
  onDoorSwingChange: (swing: DoorSwingChoice) => void;
  diagonalSwing: DiagonalSwing;
  onDiagonalSwingChange: (swing: DiagonalSwing) => void;
  selectedPlayerSpeed: 1 | 2 | null;
  onTogglePlayerSpeed: () => void;
}

export default function BottomBar({
  tool,
  onToolChange,
  isPlaying,
  onTogglePlaying,
  onStep,
  onStepBack,
  canStepBack,
  tick,
  onReset,
  speed,
  onSpeedChange,
  onFitView,
  wallHeight,
  onWallHeightChange,
  doorSwing,
  onDoorSwingChange,
  diagonalSwing,
  onDiagonalSwingChange,
  selectedPlayerSpeed,
  onTogglePlayerSpeed,
}: Props) {
  const showsWallHeight = tool === 'wall' || tool === 'diagonal-wall';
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
          <button
            key={entry.tool}
            type="button"
            title={entry.hint}
            style={buttonStyle(tool === entry.tool)}
            onClick={() => onToolChange(entry.tool)}
          >
            {entry.label}
          </button>
        ))}
        {showsWallHeight && (
          <button
            type="button"
            style={buttonStyle(wallHeight === 'low')}
            title="Low barriers block movement, but spells can be cast over them. Full walls block both."
            onClick={() => onWallHeightChange(wallHeight === 'low' ? 'full' : 'low')}
          >
            {wallHeight === 'low' ? 'Low barrier' : 'Full wall'}
          </button>
        )}
        {tool === 'door' && (
          <>
            <button
              type="button"
              style={buttonStyle(false)}
              title="Which end of the door its hinge is on. The door swings about this end."
              onClick={() => onDoorSwingChange({ ...doorSwing, hingeAtEnd: !doorSwing.hingeAtEnd })}
            >
              {doorSwing.hingeAtEnd ? 'Hinge: north / east end' : 'Hinge: south / west end'}
            </button>
            <button
              type="button"
              style={buttonStyle(false)}
              title="Which side of the door's edge it swings open into. It only opens this way."
              onClick={() => onDoorSwingChange({ ...doorSwing, swingsHigh: !doorSwing.swingsHigh })}
            >
              {doorSwing.swingsHigh ? 'Opens toward north / east' : 'Opens toward south / west'}
            </button>
            <button
              type="button"
              style={buttonStyle(false)}
              title="Diagonal doors block a whole tile. Open, they swing 90 degrees into the tile above, below, left or right of where they closed, about the matching corner."
              onClick={() => {
                const next = DIAGONAL_SWINGS[(DIAGONAL_SWINGS.findIndex((entry) => entry.swing === diagonalSwing) + 1) % DIAGONAL_SWINGS.length];
                onDiagonalSwingChange(next.swing);
              }}
            >
              Diagonal opens {DIAGONAL_SWINGS.find((entry) => entry.swing === diagonalSwing)?.arrow}{' '}
              {DIAGONAL_SWINGS.find((entry) => entry.swing === diagonalSwing)?.label}
            </button>
          </>
        )}
        {tool === 'move-player' && selectedPlayerSpeed !== null && (
          <button
            type="button"
            style={buttonStyle(false)}
            title="Running covers two tiles per tick, walking one. Click to switch the selected player."
            onClick={onTogglePlayerSpeed}
          >
            {selectedPlayerSpeed === 2 ? 'Running (2 tiles)' : 'Walking (1 tile)'}
          </button>
        )}
        <span style={dividerStyle} />
        <button type="button" style={buttonStyle(isPlaying)} onClick={onTogglePlaying}>
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          style={{ ...buttonStyle(false), opacity: canStepBack ? 1 : 0.45, cursor: canStepBack ? 'pointer' : 'default' }}
          disabled={!canStepBack}
          title="Go back one tick"
          onClick={onStepBack}
        >
          Step back
        </button>
        <button type="button" style={buttonStyle(false)} onClick={onStep}>
          Step
        </button>
        <span
          title="Ticks since the start of the run (0.6 s each)"
          style={{ minWidth: '4.5rem', textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: colors.accentText }}
        >
          Tick {tick}
        </span>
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
