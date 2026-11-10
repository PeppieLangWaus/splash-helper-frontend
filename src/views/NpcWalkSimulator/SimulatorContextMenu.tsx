import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { colors } from '../../theme';
import { CONTEXT_MENU_ACTION_LABELS } from './contextMenu';
import type { ContextMenuAction } from './contextMenu';
import { loadRecentLabelColors, saveRecentLabelColors, withRecentColor } from './labelColors';
import { MAX_LABEL_LENGTH } from './labels';
import type { SequencerMenuItem, SequencerOrder } from './sequencerMenu';
import { buttonStyle } from './uiStyles';
import { fieldInputStyle } from './settingsHelpers';

const VIEWPORT_MARGIN = 8;
const SWATCH_SIZE = 22;
const LEAVE_MARGIN_PX = 48;
const SUBMENU_ANIMATION_MS = 160;
const DEFAULT_BORDER_COLOR = colors.borderStrong;

export type PlainContextMenuAction = Exclude<ContextMenuAction, 'set-label' | 'edit-label'>;

export interface EditableLabel {
  text: string;
  color: string | null;
}

interface Props {
  x: number;
  y: number;
  actions: ContextMenuAction[];
  sequencerItems: SequencerMenuItem[];
  label: EditableLabel | null;
  onAction: (action: PlainContextMenuAction) => void;
  onSequencerOrder: (order: SequencerOrder) => void;
  onApplyLabel: (text: string, color: string | null) => void;
  onClose: () => void;
}

const menuStyle: CSSProperties = {
  position: 'fixed',
  zIndex: 50,
  minWidth: 160,
  background: colors.panel,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 10,
  padding: '0.3rem',
  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  color: colors.text,
  fontSize: '0.88rem',
};

interface MenuButtonProps {
  label: string;
  isDanger?: boolean;
  isIndented?: boolean;
  trailing?: string;
  isExpanded?: boolean;
  onSelect: () => void;
}

function MenuButton({ label, isDanger = false, isIndented = false, trailing, isExpanded, onSelect }: MenuButtonProps) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <button
      type="button"
      role="menuitem"
      aria-haspopup={isExpanded === undefined ? undefined : 'menu'}
      aria-expanded={isExpanded}
      onClick={onSelect}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsHovered(true)}
      onBlur={() => setIsHovered(false)}
      style={{
        background: isHovered ? colors.panelHover : 'transparent',
        border: 'none',
        borderRadius: 6,
        color: isDanger ? colors.dangerText : colors.text,
        padding: isIndented ? '0.4rem 0.7rem 0.4rem 1.4rem' : '0.4rem 0.7rem',
        textAlign: 'left',
        cursor: 'pointer',
        fontSize: 'inherit',
        display: 'flex',
        justifyContent: 'space-between',
        gap: '1rem',
      }}
    >
      {label}
      {trailing && (
        <span
          aria-hidden="true"
          style={{ display: 'inline-block', transform: isExpanded ? 'rotate(90deg)' : 'none', transition: `transform ${SUBMENU_ANIMATION_MS}ms ease` }}
        >
          {trailing}
        </span>
      )}
    </button>
  );
}

function MenuItem({ action, onSelect }: { action: ContextMenuAction; onSelect: () => void }) {
  return <MenuButton label={CONTEXT_MENU_ACTION_LABELS[action]} isDanger={action === 'remove' || action === 'remove-label'} onSelect={onSelect} />;
}

interface SequencerItemProps {
  item: SequencerMenuItem;
  onOrder: (order: SequencerOrder) => void;
}

function SequencerItem({ item, onOrder }: SequencerItemProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { order, children } = item;
  if (!children) return <MenuButton label={item.label} onSelect={() => order && onOrder(order)} />;
  return (
    <div onMouseEnter={() => setIsExpanded(true)} onMouseLeave={() => setIsExpanded(false)}>
      <MenuButton label={item.label} trailing="▸" isExpanded={isExpanded} onSelect={() => setIsExpanded((previous) => !previous)} />
      <div
        style={{
          display: 'grid',
          gridTemplateRows: isExpanded ? '1fr' : '0fr',
          visibility: isExpanded ? 'visible' : 'hidden',
          transition: `grid-template-rows ${SUBMENU_ANIMATION_MS}ms ease, visibility 0s linear ${isExpanded ? 0 : SUBMENU_ANIMATION_MS}ms`,
        }}
      >
        <div style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {children.map((child) => (
            <MenuButton key={child.label} label={child.label} isIndented onSelect={() => child.order && onOrder(child.order)} />
          ))}
        </div>
      </div>
    </div>
  );
}

interface LabelEditorProps {
  label: EditableLabel | null;
  onApply: (text: string, color: string | null) => void;
  onCancel: () => void;
}

function LabelEditor({ label, onApply, onCancel }: LabelEditorProps) {
  const [text, setText] = useState(label?.text ?? '');
  const [color, setColor] = useState<string | null>(label?.color ?? null);
  const [recentColors, setRecentColors] = useState(loadRecentLabelColors);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (color) {
      const updated = withRecentColor(recentColors, color);
      setRecentColors(updated);
      saveRecentLabelColors(updated);
    }
    onApply(text, color);
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', padding: '0.4rem', width: 200 }}>
      <input
        type="text"
        aria-label="Label text"
        placeholder="Label text"
        autoFocus
        maxLength={MAX_LABEL_LENGTH}
        style={{ ...fieldInputStyle, width: '100%', boxSizing: 'border-box' }}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <span style={{ color: colors.textMuted }}>Border colour</span>
      <HexColorPicker color={color ?? DEFAULT_BORDER_COLOR} onChange={setColor} style={{ width: '100%', height: 130 }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <HexColorInput
          color={color ?? DEFAULT_BORDER_COLOR}
          onChange={setColor}
          prefixed
          aria-label="Border colour as hex"
          style={{ ...fieldInputStyle, width: '100%', minWidth: 0, boxSizing: 'border-box', fontFamily: 'monospace' }}
        />
        <button type="button" style={{ ...buttonStyle(false), flexShrink: 0 }} disabled={color === null} onClick={() => setColor(null)}>
          Default
        </button>
      </div>
      {recentColors.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: colors.textFaint, fontSize: '0.78rem' }}>
          <span>Recent</span>
          {recentColors.map((recent) => (
            <button
              key={recent}
              type="button"
              title={recent}
              aria-label={`Use ${recent}`}
              onClick={() => setColor(recent)}
              style={{
                width: SWATCH_SIZE,
                height: SWATCH_SIZE,
                padding: 0,
                borderRadius: 4,
                background: recent,
                border: `2px solid ${recent === color ? colors.text : colors.borderStrong}`,
                cursor: 'pointer',
              }}
            />
          ))}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
        <button type="button" style={buttonStyle(false)} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" style={buttonStyle(true)}>
          Apply
        </button>
      </div>
    </form>
  );
}

export default function SimulatorContextMenu({ x, y, actions, sequencerItems, label, onAction, onSequencerOrder, onApplyLabel, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [position, setPosition] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    function keepInsideViewport() {
      const { width, height } = menu!.getBoundingClientRect();
      setPosition({
        left: Math.max(VIEWPORT_MARGIN, Math.min(x, window.innerWidth - width - VIEWPORT_MARGIN)),
        top: Math.max(VIEWPORT_MARGIN, Math.min(y, window.innerHeight - height - VIEWPORT_MARGIN)),
      });
    }
    keepInsideViewport();
    const observer = new ResizeObserver(keepInsideViewport);
    observer.observe(menu);
    return () => observer.disconnect();
  }, [x, y, isEditingLabel]);

  useEffect(() => {
    function dismissOutside(event: Event) {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      onClose();
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    }
    window.addEventListener('pointerdown', dismissOutside, true);
    window.addEventListener('wheel', dismissOutside, { capture: true, passive: true });
    window.addEventListener('keydown', dismissOnEscape, true);
    window.addEventListener('resize', onClose);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('pointerdown', dismissOutside, true);
      window.removeEventListener('wheel', dismissOutside, true);
      window.removeEventListener('keydown', dismissOnEscape, true);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  useEffect(() => {
    if (isEditingLabel) return;
    function closeWhenPointerLeaves(event: PointerEvent) {
      const menu = menuRef.current;
      if (!menu) return;
      const bounds = menu.getBoundingClientRect();
      const isNear =
        event.clientX >= bounds.left - LEAVE_MARGIN_PX &&
        event.clientX <= bounds.right + LEAVE_MARGIN_PX &&
        event.clientY >= bounds.top - LEAVE_MARGIN_PX &&
        event.clientY <= bounds.bottom + LEAVE_MARGIN_PX;
      if (!isNear) onClose();
    }
    window.addEventListener('pointermove', closeWhenPointerLeaves);
    return () => window.removeEventListener('pointermove', closeWhenPointerLeaves);
  }, [isEditingLabel, onClose]);

  function choose(action: ContextMenuAction) {
    if (action === 'set-label' || action === 'edit-label') setIsEditingLabel(true);
    else onAction(action);
  }

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Simulator actions"
      style={{ ...menuStyle, ...position }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {isEditingLabel ? (
        <LabelEditor label={label} onApply={onApplyLabel} onCancel={onClose} />
      ) : (
        <>
          {sequencerItems.map((item) => (
            <SequencerItem key={item.label} item={item} onOrder={onSequencerOrder} />
          ))}
          {sequencerItems.length > 0 && <div role="separator" style={{ height: 1, margin: '0.2rem 0.4rem', background: colors.border }} />}
          {actions.map((action) => (
            <MenuItem key={action} action={action} onSelect={() => choose(action)} />
          ))}
        </>
      )}
    </div>
  );
}
