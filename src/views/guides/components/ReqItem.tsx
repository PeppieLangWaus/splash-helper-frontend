import type { ReactNode } from 'react';
import { colors } from '../../../theme';
import { gs } from '../style/guideTheme';

const s = {
  optionalItem: { ...gs.li, color: colors.textFaint, listStyleType: 'circle' },
  badge: {
    display: 'inline-block',
    marginRight: '0.45rem',
    padding: '0.05rem 0.4rem',
    border: `1px dashed ${colors.borderStrong}`,
    borderRadius: 4,
    background: colors.panelAlt,
    color: colors.textFaint,
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    verticalAlign: 'baseline',
  },
} as const;

export default function ReqItem({ optional = false, children }: { optional?: boolean; children: ReactNode }) {
  if (!optional) return <li style={gs.li}>{children}</li>;

  return (
    <li style={s.optionalItem}>
      <span style={s.badge}>Optional</span>
      {children}
    </li>
  );
}
