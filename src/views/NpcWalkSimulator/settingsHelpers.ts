import type { CSSProperties } from 'react';
import type { SimulationSetup } from '../../simulator/simulation';
import { colors } from '../../theme';

export const fieldInputStyle: CSSProperties = {
  background: colors.inputBg,
  border: `1px solid ${colors.inputBorder}`,
  borderRadius: 4,
  color: colors.text,
  padding: '0.25rem 0.4rem',
  width: 80,
};

export const smallButtonStyle: CSSProperties = {
  background: colors.panelHover,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 4,
  color: colors.textMuted,
  padding: '0.15rem 0.45rem',
  cursor: 'pointer',
  fontSize: '0.75rem',
};

export function toNumber(value: string): number | null {
  const parsed = Number(value);
  return value.trim() === '' || Number.isNaN(parsed) ? null : parsed;
}

export function describePlayer(player: SimulationSetup['players'][number], index: number): string {
  if (player.kind === 'blocker') return `Player ${index} (blocker)`;
  return player.attack ? `Player ${index} (splasher)` : `Player ${index}`;
}
