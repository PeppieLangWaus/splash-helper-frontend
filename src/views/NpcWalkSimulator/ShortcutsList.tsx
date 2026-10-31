import { colors } from '../../theme';
import { SHORTCUT_SECTIONS } from './shortcuts';

export default function ShortcutsList() {
  return (
    <>
      {SHORTCUT_SECTIONS.map((section) => (
        <div key={section.title}>
          <h3 style={{ margin: '0 0 0.3rem', fontSize: '0.72rem', letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.textFaint }}>{section.title}</h3>
          {section.entries.map((entry) => (
            <div key={entry.keys} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', padding: '0.2rem 0', fontSize: '0.82rem', color: colors.textMuted }}>
              <span>{entry.action}</span>
              <kbd style={{ whiteSpace: 'nowrap', background: colors.inputBg, border: `1px solid ${colors.borderStrong}`, borderRadius: 4, padding: '0 0.4rem', color: colors.text, fontFamily: 'inherit', fontSize: '0.75rem' }}>
                {entry.keys}
              </kbd>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
