import { useState, type CSSProperties } from 'react';
import { colors } from '../../../theme';
import { embedViewPathOf } from '../../NpcWalkSimulator/embedView';
import { buttonStyle } from '../../NpcWalkSimulator/uiStyles';
import { useContextMenu } from '../../AdminView/ContextMenu';

type SceneProps = { guideName: string; sceneId?: never } | { sceneId: string; guideName?: never };

/** A Tile Packs plugin import: `code` is the JSON the reader ends up with on their clipboard. */
export type TilePack = { name: string; code: string };

type Props = SceneProps & {
  title?: string;
  height?: number | string;
  width?: number | string;
  style?: CSSProperties;
  tilePacks?: TilePack[];
};

const COPIED_FEEDBACK_MS = 1500;

/** A read-only simulator scene inside a guide, with playback controls and a link to the full viewer. */
export default function GuideSimulator({ guideName, sceneId, title = 'Simulator scene', height = 420, width = '100%', style, tilePacks = [] }: Props) {
  const src = embedViewPathOf(guideName !== undefined ? { guideName } : { sceneId });
  const [copied, setCopied] = useState(false);
  const contextMenu = useContextMenu();

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_FEEDBACK_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div style={{ position: 'relative', width }}>
      <iframe
        src={src}
        title={title}
        loading="lazy"
        style={{
          width: '100%',
          height,
          border: `1px solid ${colors.border}`,
          borderRadius: 8,
          background: colors.bg,
          display: 'block',
          ...style,
        }}
      />
      {tilePacks.length > 0 && (
        <button
          type="button"
          style={{ ...buttonStyle(false), position: 'absolute', top: 12, left: 12 }}
          onClick={(event) => {
            if (tilePacks.length === 1) return void copy(tilePacks[0].code);
            contextMenu.open(event, tilePacks.map(({ name, code }) => ({ label: name, onClick: () => void copy(code) })));
          }}
        >
          {copied ? 'Copied' : 'Copy tiles'}
        </button>
      )}
      {contextMenu.menu}
    </div>
  );
}
