export type StepTextSegment =
  | { kind: 'text'; text: string }
  | { kind: 'tile'; text: string }
  | { kind: 'bold' | 'italic' | 'underline'; children: StepTextSegment[] };

const MARKUP = /\[([^\]]+)\]|\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*/g;

const EMPHASIS_GROUPS = [
  { group: 2, kind: 'bold' },
  { group: 3, kind: 'underline' },
  { group: 4, kind: 'italic' },
] as const;

/**
 * Reads the light markup of a guide step: `[1]` or `[NE]` is a tile marker, `**bold**`, `*italic*` and `__underline__` style the text between
 * their markers and can be nested. Markers with no partner stay as the plain characters they are.
 */
export function parseStepText(text: string): StepTextSegment[] {
  const segments: StepTextSegment[] = [];
  let consumed = 0;
  for (const match of text.matchAll(MARKUP)) {
    if (match.index > consumed) segments.push({ kind: 'text', text: text.slice(consumed, match.index) });
    consumed = match.index + match[0].length;
    if (match[1] !== undefined) {
      segments.push({ kind: 'tile', text: match[1] });
      continue;
    }
    const emphasis = EMPHASIS_GROUPS.find(({ group }) => match[group] !== undefined)!;
    segments.push({ kind: emphasis.kind, children: parseStepText(match[emphasis.group]) });
  }
  if (consumed < text.length) segments.push({ kind: 'text', text: text.slice(consumed) });
  return segments;
}
