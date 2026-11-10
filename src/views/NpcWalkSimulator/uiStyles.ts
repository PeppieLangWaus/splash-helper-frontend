import type { CSSProperties } from 'react';
import { colors, fontSerif } from '../../theme';

export function buttonStyle(active: boolean): CSSProperties {
  return {
    background: active ? colors.accent : colors.panelHover,
    border: `1px solid ${active ? colors.accent : colors.borderStrong}`,
    borderRadius: 6,
    color: active ? '#fff' : colors.textMuted,
    padding: '0.35rem 0.75rem',
    cursor: 'pointer',
    fontSize: '0.85rem',
    fontFamily: fontSerif,
    fontWeight: 700,
  };
}

export function iconButtonStyle(active: boolean): CSSProperties {
  return { ...buttonStyle(active), display: 'inline-flex', alignItems: 'center', padding: '0.25rem' };
}

export const smallInputStyle: CSSProperties = {
  background: colors.inputBg,
  border: `1px solid ${colors.inputBorder}`,
  borderRadius: 4,
  color: colors.text,
  padding: '0.25rem 0.4rem',
  width: 90,
};
