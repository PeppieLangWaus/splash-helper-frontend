import type { CSSProperties, ReactNode } from 'react';
import './OSRSTile.css';

export interface RSTileAssets {
  borderThickness: number;
  /** 9-slice sheet: corners of borderThickness, with the edge and background tiles between them. */
  image: string;
}

export type OSRSTileType = 'gray' | 'red' | 'black';
export type OSRSTileSize = 'square' | 'normal' | 'wide';
export type OSRSTileContentType = 'equipment' | 'text';

const SIZE_PRESETS: Record<OSRSTileSize, { width: number; height: number }> = {

  square: { width: 36, height: 36 },

  normal: { width: 36, height: 32 },

  wide: { width: 78, height: 36 },
};

function toCssSize(value: string | number | undefined): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'number' ? `${value}px` : value;
}

interface Props {
  assets: RSTileAssets;
  content: ReactNode;
  type: OSRSTileType;
  width?: string | number;
  height?: string | number;

  sizeType?: OSRSTileSize;

  contentType: OSRSTileContentType;
}

export default function OSRSTile({ assets, content, type, width, height, sizeType, contentType }: Props) {
  const preset = SIZE_PRESETS[sizeType ?? 'normal'];
  const cssWidth = toCssSize(width) ?? `${preset.width}px`;
  const cssHeight = toCssSize(height) ?? `${preset.height}px`;

  const cssVars = {
    '--rt-border-thickness-x': `${(assets.borderThickness / preset.width) * 100}%`,
    '--rt-border-thickness-y': `${(assets.borderThickness / preset.height) * 100}%`,
    '--rt-border-image': `url(${assets.image})`,
    '--rt-border-slice': assets.borderThickness,
  } as CSSProperties;

  return (
    <div className={`osrs-tile osrs-tile--${type}`} style={{ ...cssVars, width: cssWidth, height: cssHeight }}>
      <div className="osrs-tile__frame" />
      {contentType === 'equipment' && <div className="osrs-tile__equipment-icon">{content}</div>}
      {contentType === 'text' && <div className="osrs-tile__content">{content}</div>}
    </div>
  );
}
