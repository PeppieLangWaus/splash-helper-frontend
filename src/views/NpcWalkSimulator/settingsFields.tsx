import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CSSProperties, ReactNode } from 'react';
import { colors } from '../../theme';
import MaterialIcon from './MaterialIcon';
import { fieldInputStyle, toNumber } from './settingsHelpers';

const fieldStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  color: colors.textMuted,
  fontSize: '0.85rem',
};

function LabelWithHelp({ label, help }: { label: string; help?: ReactNode }) {
  if (!help) return <span>{label}</span>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {label}
      <HelpTip>{help}</HelpTip>
    </span>
  );
}

/** `groupsControls` renders a div, since inside a label every click would also press the label's first button. */
export function Field({ label, help, children, groupsControls = false }: { label: string; help?: ReactNode; children: ReactNode; groupsControls?: boolean }) {
  const Wrapper = groupsControls ? 'div' : 'label';
  return (
    <Wrapper style={fieldStyle}>
      <LabelWithHelp label={label} help={help} />
      {children}
    </Wrapper>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <span style={{ color: colors.textFaint, fontSize: '0.78rem', lineHeight: 1.5 }}>{children}</span>;
}

const TIP_WIDTH = 240;
const TIP_GAP = 6;
const VIEWPORT_MARGIN = 8;

interface TipPlacement {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/** Places the popup under the icon, or above it when there is more room there, and keeps it inside the viewport. */
function placeTip(anchor: DOMRect): TipPlacement {
  const left = Math.max(VIEWPORT_MARGIN, Math.min(anchor.left - 8, window.innerWidth - TIP_WIDTH - VIEWPORT_MARGIN));
  const roomBelow = window.innerHeight - anchor.bottom - TIP_GAP - VIEWPORT_MARGIN;
  const roomAbove = anchor.top - TIP_GAP - VIEWPORT_MARGIN;
  if (roomBelow >= roomAbove) return { left, top: anchor.bottom + TIP_GAP, maxHeight: roomBelow };
  return { left, bottom: window.innerHeight - anchor.top + TIP_GAP, maxHeight: roomAbove };
}

/** A small question mark that shows `children` in a popup while hovered or focused. The popup is drawn on the page body so no panel clips it. */
export function HelpTip({ children }: { children: ReactNode }) {
  const [placement, setPlacement] = useState<TipPlacement | null>(null);
  const iconRef = useRef<HTMLSpanElement>(null);
  const isOpen = placement !== null;

  function open() {
    if (iconRef.current) setPlacement(placeTip(iconRef.current.getBoundingClientRect()));
  }

  function close() {
    setPlacement(null);
  }

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [isOpen]);

  return (
    <span style={{ display: 'inline-flex', flexShrink: 0 }} onMouseEnter={open} onMouseLeave={close}>
      <span
        ref={iconRef}
        role="img"
        aria-label="Help"
        tabIndex={0}
        onFocus={open}
        onBlur={close}
        style={{
          width: 16,
          height: 16,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '50%',
          border: `1px solid ${colors.borderStrong}`,
          color: colors.textFaint,
          fontSize: '0.7rem',
          fontWeight: 700,
          cursor: 'help',
          outline: 'none',
        }}
      >
        ?
      </span>
      {placement &&
        createPortal(
          <span
            role="tooltip"
            style={{
              position: 'fixed',
              ...placement,
              width: TIP_WIDTH,
              overflowY: 'auto',
              zIndex: 1000,
              boxSizing: 'border-box',
              padding: '0.5rem 0.65rem',
              background: colors.panelAlt,
              border: `1px solid ${colors.borderStrong}`,
              borderRadius: 8,
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
              color: colors.textMuted,
              fontSize: '0.78rem',
              fontWeight: 400,
              lineHeight: 1.5,
              textAlign: 'left',
              textTransform: 'none',
              letterSpacing: 'normal',
              pointerEvents: 'none',
            }}
          >
            {children}
          </span>,
          document.body,
        )}
    </span>
  );
}

export function SectionTitle({ children, help }: { children: ReactNode; help?: ReactNode }) {
  return (
    <h3
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        margin: '0.25rem 0 0',
        fontSize: '0.72rem',
        letterSpacing: '0.06em',
        textTransform: 'uppercase',
        color: colors.textFaint,
        borderBottom: `1px solid ${colors.border}`,
        paddingBottom: 3,
      }}
    >
      {children}
      {help && <HelpTip>{help}</HelpTip>}
    </h3>
  );
}

interface NumberFieldProps {
  label: string;
  help?: ReactNode;
  value: number;
  min: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}

/** Calls `onChange` with the value clamped to the field's limits and rounded to whole numbers unless a step is given. */
export function NumberField({ label, help, value, min, max, step, onChange }: NumberFieldProps) {
  return (
    <Field label={label} help={help}>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        style={fieldInputStyle}
        value={value}
        onChange={(event) => {
          const parsed = toNumber(event.target.value);
          if (parsed === null) return;
          const bounded = Math.max(min, max === undefined ? parsed : Math.min(max, parsed));
          onChange(step === undefined ? Math.round(bounded) : bounded);
        }}
      />
    </Field>
  );
}

const ICON_TRANSITION = 'opacity 0.18s ease, transform 0.18s ease, color 0.18s ease';

interface ToggleSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  title?: string;
  help?: ReactNode;
}

/** A labelled on/off switch drawn with the Toggle Off and Toggle On icons, cross-fading and sliding between them. */
export function ToggleSwitch({ label, checked, onChange, title, help }: ToggleSwitchProps) {
  const layer = (visible: boolean): CSSProperties => ({
    position: 'absolute',
    inset: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    opacity: visible ? 1 : 0,
    transform: visible ? 'scale(1)' : 'scale(0.7)',
    transition: ICON_TRANSITION,
  });
  const icons = (
    <span style={{ position: 'relative', width: 40, height: 28, flexShrink: 0, color: checked ? colors.accentText : colors.textFaint, transition: ICON_TRANSITION }}>
      <span style={layer(!checked)}>
        <MaterialIcon name="toggle_off" size={40} />
      </span>
      <span style={layer(checked)}>
        <MaterialIcon name="toggle_on" size={40} />
      </span>
    </span>
  );
  const rowStyle: CSSProperties = { ...fieldStyle, cursor: 'pointer', width: '100%', textAlign: 'left' };

  if (!help) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        title={title}
        onClick={() => onChange(!checked)}
        style={{ ...rowStyle, background: 'none', border: 'none', padding: 0 }}
      >
        <span>{label}</span>
        {icons}
      </button>
    );
  }

  // The help icon cannot sit inside the switch button, so the row handles the click and the button only carries the label.
  return (
    <div style={rowStyle} title={title} onClick={() => onChange(!checked)}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit', cursor: 'pointer' }}
        >
          {label}
        </button>
        <span onClick={(event) => event.stopPropagation()}>
          <HelpTip>{help}</HelpTip>
        </span>
      </span>
      {icons}
    </div>
  );
}
