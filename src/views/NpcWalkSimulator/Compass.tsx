import { COMPASS_DIRECTIONS, rotatePoint, turnsForTop } from './camera';
import type { CompassDirection } from './camera';
import { colors } from '../../theme';
import MaterialIcon from './MaterialIcon';

const RADIUS = 30;
const LABEL_RADIUS = 21;
const LETTER_HIT_RADIUS = 9;

const LETTERS: Record<CompassDirection, string> = { north: 'N', east: 'E', south: 'S', west: 'W' };
const DIRECTION_ON_MAP: Record<CompassDirection, { x: number; y: number }> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
};

interface Props {
  top: CompassDirection;
  onTopChange: (top: CompassDirection) => void;
  onFitView: () => void;
}

export default function Compass({ top, onTopChange, onFitView }: Props) {
  const turns = turnsForTop(top);
  const centre = RADIUS + 2;
  const size = centre * 2;
  return (
    <div
      style={{
        pointerEvents: 'auto',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
        padding: 8,
        background: colors.panel,
        border: `1px solid ${colors.border}`,
        borderRadius: 8,
      }}
    >
      <svg width={size} height={size} role="group" aria-label={`${LETTERS[top]} is at the top of the map`}>
        <circle cx={centre} cy={centre} r={RADIUS} fill={colors.panelAlt} stroke={colors.borderStrong} />
        {COMPASS_DIRECTIONS.map((direction) => {
          const onScreen = rotatePoint(turns, DIRECTION_ON_MAP[direction].x, DIRECTION_ON_MAP[direction].y);
          const isNorth = direction === 'north';
          const isTop = direction === top;
          const x = centre + onScreen.x * LABEL_RADIUS;
          const y = centre + onScreen.y * LABEL_RADIUS;
          return (
            <g
              key={direction}
              role="button"
              tabIndex={0}
              aria-label={`Put ${direction} at the top of the map`}
              aria-pressed={isTop}
              style={{ cursor: 'pointer', outline: 'none' }}
              onClick={() => onTopChange(direction)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onTopChange(direction);
                }
              }}
            >
              <title>{`Put ${direction} at the top`}</title>
              <circle cx={x} cy={y} r={LETTER_HIT_RADIUS} fill="transparent" />
              <text
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={isNorth ? 15 : 12}
                fontWeight={700}
                fill={isNorth ? colors.accentText : colors.textMuted}
                style={{ pointerEvents: 'none' }}
              >
                {LETTERS[direction]}
              </text>
            </g>
          );
        })}
      </svg>
      <button
        type="button"
        title="Fit the whole scene in view"
        onClick={onFitView}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          background: colors.inputBg,
          border: `1px solid ${colors.inputBorder}`,
          borderRadius: 4,
          color: colors.text,
          padding: '0.15rem 0.45rem',
          fontSize: '0.75rem',
          cursor: 'pointer',
        }}
      >
        <MaterialIcon name="fit_screen" size={16} />
        Fit view
      </button>
    </div>
  );
}
