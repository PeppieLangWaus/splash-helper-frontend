import type { CSSProperties } from 'react';
import { colors } from '../../theme';

export const barStyle: CSSProperties = {
  pointerEvents: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.4rem 0.5rem',
  background: colors.panel,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 14,
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
};

export function iconButtonStyle(active: boolean, disabled = false): CSSProperties {
  return {
    position: 'relative',
    width: 42,
    height: 42,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: active ? colors.accent : colors.panelHover,
    border: `1px solid ${active ? colors.accentHover : colors.borderStrong}`,
    borderRadius: 8,
    color: active ? '#fff' : colors.textMuted,
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled ? 0.45 : 1,
    padding: 0,
  };
}
