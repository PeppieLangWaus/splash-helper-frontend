import { useState } from 'react';
import { colors } from '../../../theme';
import { gs } from '../style/guideTheme';
import { JsonHighlight } from './JsonHighlight';

export type CodeBlockEntry = { title: string; code: string };

const COPIED_FEEDBACK_MS = 1500;

const s = {
  body: { padding: '0 1rem 0.85rem' },
  codeFrame: { position: 'relative' as const },
  pre: {
    background: colors.inputBg,
    border: `1px solid ${colors.inputBorder}`,
    borderRadius: 6,
    padding: '0.75rem 4.5rem 0.75rem 0.6rem',
    margin: 0,
    maxHeight: 320,
    overflow: 'auto',
    color: colors.textMuted,
    fontSize: '0.7rem',
    lineHeight: 1.25,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    whiteSpace: 'pre' as const,
  },
  copy: {
    position: 'absolute' as const,
    top: '0.5rem',
    right: '0.5rem',
    background: colors.panelAlt,
    border: `1px solid ${colors.borderStrong}`,
    borderRadius: 6,
    padding: '0.25rem 0.6rem',
    color: colors.text,
    fontSize: '0.75rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
} as const;

function parseJson(code: string): unknown {
  try {
    return JSON.parse(code);
  } catch {
    return undefined;
  }
}

function toDisplayText(code: string): string {
  const parsed = parseJson(code);
  if (!Array.isArray(parsed) || parsed.length === 0) return code;
  const lines = parsed.map((entry) => `  ${JSON.stringify(entry)}`);
  return `[\n${lines.join(',\n')}\n]`;
}

function toCopyText(code: string): string {
  const parsed = parseJson(code);
  return parsed === undefined ? code : JSON.stringify(parsed);
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button type="button" style={s.copy} onClick={copy}>
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export function CodeBlockList({ blocks }: { blocks: CodeBlockEntry[] }) {
  return (
    <div className="guide-faq">
      {blocks.map((block) => (
        <details key={block.title} style={gs.faqItem}>
          <summary style={gs.faqSummary}>
            <svg
              className="guide-faq-chevron"
              width="12"
              height="12"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path d="M5 2l7 6-7 6" stroke={colors.textFaint} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {block.title}
          </summary>
          <div style={s.body}>
            <div style={s.codeFrame}>
              <pre style={s.pre}><code><JsonHighlight code={toDisplayText(block.code)} /></code></pre>
              <CopyButton text={toCopyText(block.code)} />
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
