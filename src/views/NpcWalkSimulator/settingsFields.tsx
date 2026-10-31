import { useState } from 'react';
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

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={fieldStyle}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return <span style={{ color: colors.textFaint, fontSize: '0.78rem', lineHeight: 1.5 }}>{children}</span>;
}

/** A small question mark that shows `children` in a popup while hovered or focused. */
export function HelpTip({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <span
        role="img"
        aria-label="Help"
        tabIndex={0}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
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
      {isOpen && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            top: '100%',
            left: -8,
            marginTop: 6,
            width: 240,
            zIndex: 30,
            padding: '0.5rem 0.65rem',
            background: colors.panelAlt,
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 8,
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
            color: colors.textMuted,
            fontSize: '0.78rem',
            fontWeight: 400,
            lineHeight: 1.5,
            textTransform: 'none',
            letterSpacing: 'normal',
          }}
        >
          {children}
        </span>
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
  value: number;
  min: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}

/** Calls `onChange` with the value clamped to the field's limits and rounded to whole numbers unless a step is given. */
export function NumberField({ label, value, min, max, step, onChange }: NumberFieldProps) {
  return (
    <Field label={label}>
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
}

/** A labelled on/off switch drawn with the Toggle Off and Toggle On icons, cross-fading and sliding between them. */
export function ToggleSwitch({ label, checked, onChange, title }: ToggleSwitchProps) {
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
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      title={title}
      onClick={() => onChange(!checked)}
      style={{ ...fieldStyle, background: 'none', border: 'none', padding: 0, cursor: 'pointer', width: '100%', textAlign: 'left' }}
    >
      <span>{label}</span>
      <span style={{ position: 'relative', width: 40, height: 28, flexShrink: 0, color: checked ? colors.accentText : colors.textFaint, transition: ICON_TRANSITION }}>
        <span style={layer(!checked)}>
          <MaterialIcon name="toggle_off" size={40} />
        </span>
        <span style={layer(checked)}>
          <MaterialIcon name="toggle_on" size={40} />
        </span>
      </span>
    </button>
  );
}
