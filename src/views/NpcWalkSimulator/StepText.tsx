import type { CSSProperties, ReactNode } from 'react';
import { colors } from '../../theme';
import { parseStepText } from './stepText';
import type { StepTextSegment } from './stepText';

/** The same pill a tile label gets on the map: dark translucent fill, thin border, bold sans-serif text, sized in em so it scales with the step text. */
const tileStyle: CSSProperties = {
  display: 'inline-block',
  boxSizing: 'border-box',
  minWidth: '1.33em',
  height: '1.33em',
  lineHeight: 'calc(1.33em - 2px)',
  padding: '0 0.33em',
  verticalAlign: 'middle',
  textAlign: 'center',
  fontFamily: 'sans-serif',
  fontWeight: 700,
  fontStyle: 'normal',
  color: colors.text,
  background: 'rgba(21, 17, 13, 0.82)',
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 3,
};

function renderSegment(segment: StepTextSegment, key: number): ReactNode {
  switch (segment.kind) {
    case 'text': return segment.text;
    case 'tile': return <span key={key} style={tileStyle}>{segment.text}</span>;
    case 'bold': return <strong key={key}>{renderSegments(segment.children)}</strong>;
    case 'italic': return <em key={key}>{renderSegments(segment.children)}</em>;
    case 'underline': return <u key={key}>{renderSegments(segment.children)}</u>;
  }
}

function renderSegments(segments: StepTextSegment[]): ReactNode[] {
  return segments.map(renderSegment);
}

/** A guide step's description with its markup (tile markers, bold, italic, underline) drawn as styled text. */
export default function StepText({ text }: { text: string }) {
  return <>{renderSegments(parseStepText(text))}</>;
}
