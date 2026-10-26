import { COMPASS_DIRECTIONS, rotatePoint, turnsForTop } from './camera';
import type { CompassDirection } from './camera';
import { colors } from '../../theme';

const RADIUS = 30;
const LABEL_RADIUS = 21;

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
}

export default function Compass({ top, onTopChange }: Props) {
  const turns = turnsForTop(top);
  const centre = RADIUS + 2;
  const size = centre * 2;
  return (
    <div
      style={{
        position: 'absolute',
        top: 58,
        left: 12,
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
      <svg width={size} height={size} role="img" aria-label={`${LETTERS[top]} is at the top of the map`}>
        <circle cx={centre} cy={centre} r={RADIUS} fill={colors.panelAlt} stroke={colors.borderStrong} />
        {COMPASS_DIRECTIONS.map((direction) => {
          const onScreen = rotatePoint(turns, DIRECTION_ON_MAP[direction].x, DIRECTION_ON_MAP[direction].y);
          const isNorth = direction === 'north';
          return (
            <text
              key={direction}
              x={centre + onScreen.x * LABEL_RADIUS}
              y={centre + onScreen.y * LABEL_RADIUS}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={isNorth ? 15 : 12}
              fontWeight={700}
              fill={isNorth ? colors.accentText : colors.textMuted}
            >
              {LETTERS[direction]}
            </text>
          );
        })}
      </svg>
      <label style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, fontSize: '0.7rem', color: colors.textFaint }}>
        Top of map
        <select
          value={top}
          onChange={(event) => onTopChange(event.target.value as CompassDirection)}
          style={{
            background: colors.inputBg,
            border: `1px solid ${colors.inputBorder}`,
            borderRadius: 4,
            color: colors.text,
            padding: '0.15rem 0.25rem',
          }}
        >
          {COMPASS_DIRECTIONS.map((direction) => (
            <option key={direction} value={direction}>
              {LETTERS[direction]} ({direction})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
