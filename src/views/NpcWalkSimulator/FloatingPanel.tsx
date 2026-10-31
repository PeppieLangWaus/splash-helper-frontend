import type { CSSProperties, ReactNode } from 'react';
import { colors, fontSerif } from '../../theme';

const CIRCLE_SIZE = 46;

const circleStyle: CSSProperties = {
  width: CIRCLE_SIZE,
  height: CIRCLE_SIZE,
  borderRadius: '50%',
  background: colors.panel,
  border: `1px solid ${colors.borderStrong}`,
  color: colors.accentText,
  fontSize: '1.25rem',
  lineHeight: 1,
  cursor: 'pointer',
  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
};

interface PanelToggleProps {
  glyph: ReactNode;
  title: string;
  isOpen: boolean;
  onToggle: () => void;
}

export function PanelToggle({ glyph, title, isOpen, onToggle }: PanelToggleProps) {
  return (
    <button
      type="button"
      aria-label={`${isOpen ? 'Collapse' : 'Open'} ${title}`}
      aria-pressed={isOpen}
      title={title}
      onClick={onToggle}
      style={{
        ...circleStyle,
        background: isOpen ? colors.accent : colors.panel,
        borderColor: isOpen ? colors.accentHover : colors.borderStrong,
        color: isOpen ? '#fff' : colors.accentText,
      }}
    >
      {glyph}
    </button>
  );
}

interface PanelCardProps {
  title: string;
  children: ReactNode;
}

export function PanelCard({ title, children }: PanelCardProps) {
  return (
    <section
      style={{
        width: 'min(340px, calc(100vw - 150px))',
        background: colors.panel,
        border: `1px solid ${colors.borderStrong}`,
        borderRadius: 14,
        padding: '0.7rem 1rem 0.9rem',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
        flexShrink: 0,
      }}
    >
      <h2 style={{ margin: 0, fontFamily: fontSerif, fontSize: '1rem', color: colors.text }}>{title}</h2>
      {children}
    </section>
  );
}
