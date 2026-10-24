import type { ReactNode } from 'react';
import { colors } from '../../../theme';

const TOKEN_PATTERN = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;

const tokenColors = {
  key: colors.accentText,
  string: colors.successText,
  number: colors.warningText,
  literal: colors.dangerText,
  punctuation: colors.textFaint,
} as const;

export function JsonHighlight({ code }: { code: string }) {
  const parts: ReactNode[] = [];
  let cursor = 0;

  for (const match of code.matchAll(TOKEN_PATTERN)) {
    const [text, quoted, colon, number, literal, punctuation] = match;
    if (match.index > cursor) parts.push(code.slice(cursor, match.index));

    if (quoted !== undefined && colon !== undefined) {
      parts.push(
        <span key={match.index}>
          <span style={{ color: tokenColors.key }}>{quoted}</span>
          <span style={{ color: tokenColors.punctuation }}>{colon}</span>
        </span>,
      );
    } else {
      const color =
        quoted !== undefined ? tokenColors.string
        : number !== undefined ? tokenColors.number
        : literal !== undefined ? tokenColors.literal
        : punctuation !== undefined ? tokenColors.punctuation
        : undefined;
      parts.push(<span key={match.index} style={{ color }}>{text}</span>);
    }
    cursor = match.index + text.length;
  }

  if (cursor < code.length) parts.push(code.slice(cursor));
  return <>{parts}</>;
}
