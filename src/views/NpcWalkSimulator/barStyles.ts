import type { CSSProperties } from 'react';
import { colors } from '../../theme';
import type { ViewInsets } from './camera';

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

export const GUIDE_SIDEBAR_WIDTH = 380;

/** The view-only page keeps the scene clear of the control panels along its left edge. */
export const GUIDE_VIEW_INSETS: ViewInsets = { top: 16, right: 16, bottom: 16, left: GUIDE_SIDEBAR_WIDTH + 16 };

/** The column along the left of the view-only page that holds the floating step and time panels; only the panels themselves catch the pointer. */
export const guideControlsColumnStyle: CSSProperties = {
  position: 'absolute',
  top: 0,
  bottom: 0,
  left: 0,
  width: GUIDE_SIDEBAR_WIDTH,
  boxSizing: 'border-box',
  display: 'flex',
  flexDirection: 'column',
  gap: '1rem',
  padding: '16px',
  pointerEvents: 'none',
};

export const guideMapPanelStyle: CSSProperties = {
  ...barStyle,
  padding: '0.3rem 0.9rem',
};

export const guideStepsPanelStyle: CSSProperties = {
  ...barStyle,
  flex: '0 1 auto',
  minHeight: 0,
  padding: '0.4rem 0.2rem',
};
