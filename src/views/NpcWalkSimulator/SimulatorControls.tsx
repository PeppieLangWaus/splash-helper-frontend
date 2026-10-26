import type { CSSProperties, ReactNode } from 'react';
import {
  AGGRESSION_RANGE_OVER_MAX_RANGE,
  DEFAULT_WANDER_RANGE,
  KNIGHT_RESPAWN_TICKS,
  MAX_RANGE_OVER_WANDER_RANGE,
  SERVER_TICK_MS,
  WANDER_CHANCE_COMPOUNDED,
  WANDER_CHANCE_NAIVE,
} from '../../simulator/rules';
import type { WalkRules } from '../../simulator/rules';
import type { NpcSetup, SimulationSetup } from '../../simulator/simulation';
import { colors, fontSerif } from '../../theme';

const TICKS_PER_SECOND = 1000 / SERVER_TICK_MS;

const inputStyle: CSSProperties = {
  background: colors.inputBg,
  border: `1px solid ${colors.inputBorder}`,
  borderRadius: 4,
  color: colors.text,
  padding: '0.25rem 0.4rem',
  width: 80,
};

const fieldStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  color: colors.textMuted,
  fontSize: '0.85rem',
};

const presetButtonStyle: CSSProperties = {
  background: colors.panelHover,
  border: `1px solid ${colors.borderStrong}`,
  borderRadius: 4,
  color: colors.textMuted,
  padding: '0.15rem 0.45rem',
  cursor: 'pointer',
  fontSize: '0.75rem',
};

interface FieldProps {
  label: string;
  children: ReactNode;
}

function Field({ label, children }: FieldProps) {
  return (
    <label style={fieldStyle}>
      <span>{label}</span>
      {children}
    </label>
  );
}

interface Props {
  setup: SimulationSetup;
  rules: WalkRules;
  npcIndex: number;
  onSelectNpc: (index: number) => void;
  onRemoveNpc: () => void;
  onSetupChange: (next: SimulationSetup) => void;
}

function toNumber(value: string): number | null {
  const parsed = Number(value);
  return value.trim() === '' || Number.isNaN(parsed) ? null : parsed;
}

export default function SimulatorControls({ setup, rules, npcIndex, onSelectNpc, onRemoveNpc, onSetupChange }: Props) {
  const npc = setup.npcs[npcIndex];
  const wanderRange = npc.wanderRange ?? DEFAULT_WANDER_RANGE;
  const maxRange = npc.maxRange ?? wanderRange + MAX_RANGE_OVER_WANDER_RANGE;
  const aggressionRange = npc.aggressionRange ?? maxRange + AGGRESSION_RANGE_OVER_MAX_RANGE;

  function changeRules(patch: Partial<WalkRules>) {
    onSetupChange({ ...setup, rules: { ...setup.rules, ...patch } });
  }

  function changeNpc(patch: Partial<NpcSetup>) {
    onSetupChange({ ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? { ...existing, ...patch } : existing)) });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      <Field label="Selected NPC">
        <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <select
            style={{ ...inputStyle, width: 'auto' }}
            value={npcIndex}
            onChange={(event) => onSelectNpc(Number(event.target.value))}
          >
            {setup.npcs.map((_, index) => (
              <option key={index} value={index}>
                NPC {index}
              </option>
            ))}
          </select>
          <button
            type="button"
            style={presetButtonStyle}
            disabled={setup.npcs.length <= 1}
            title="Removes the selected NPC. Players splashing it stop attacking."
            onClick={onRemoveNpc}
          >
            Remove
          </button>
        </span>
      </Field>
      <span style={{ color: colors.textFaint, fontSize: '0.75rem' }}>
        The ranges and respawn delay below belong to the selected NPC. Use the Add NPC tool to add more.
      </span>

      <Field label="Wander range (tiles)">
        <input
          type="number"
          min={0}
          max={15}
          style={inputStyle}
          value={wanderRange}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value === null) return;
            const nextWanderRange = Math.max(0, Math.min(15, Math.round(value)));
            changeNpc({ wanderRange: nextWanderRange, maxRange: undefined, aggressionRange: undefined });
          }}
        />
      </Field>

      <Field label="Max range (tiles)">
        <input
          type="number"
          min={0}
          max={20}
          style={inputStyle}
          value={maxRange}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null) changeNpc({ maxRange: Math.max(0, Math.min(20, Math.round(value))), aggressionRange: undefined });
          }}
        />
      </Field>

      <Field label="Aggression range (tiles)">
        <input
          type="number"
          min={0}
          max={21}
          style={inputStyle}
          value={aggressionRange}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null) changeNpc({ aggressionRange: Math.max(0, Math.min(21, Math.round(value))) });
          }}
        />
      </Field>

      <Field label="Wander chance per tick">
        <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <input
            type="number"
            min={0}
            max={1}
            step={0.01}
            style={{ ...inputStyle, width: 64 }}
            value={rules.moveChancePerTick}
            onChange={(event) => {
              const value = toNumber(event.target.value);
              if (value !== null) changeRules({ moveChancePerTick: Math.max(0, Math.min(1, value)) });
            }}
          />
          <button type="button" style={presetButtonStyle} onClick={() => changeRules({ moveChancePerTick: WANDER_CHANCE_COMPOUNDED })}>
            26%
          </button>
          <button type="button" style={presetButtonStyle} onClick={() => changeRules({ moveChancePerTick: WANDER_CHANCE_NAIVE })}>
            30%
          </button>
        </span>
      </Field>

      <Field label="Roll while already moving">
        <input
          type="checkbox"
          checked={rules.rollWhileMoving}
          onChange={(event) => changeRules({ rollWhileMoving: event.target.checked })}
        />
      </Field>

      <Field label="Despawn after blocked (s)">
        <input
          type="number"
          min={1}
          style={inputStyle}
          value={Math.round(rules.stuckDespawnTicks / TICKS_PER_SECOND)}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null && value >= 1) changeRules({ stuckDespawnTicks: Math.round(value * TICKS_PER_SECOND) });
          }}
        />
      </Field>

      <Field label="Respawn delay (s)">
        <input
          type="number"
          min={1}
          style={inputStyle}
          value={Math.round((npc.respawnDelayTicks ?? KNIGHT_RESPAWN_TICKS) / TICKS_PER_SECOND)}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null && value >= 1) changeNpc({ respawnDelayTicks: Math.round(value * TICKS_PER_SECOND) });
          }}
        />
      </Field>

      <Field label="In combat for (ticks) after a hit">
        <input
          type="number"
          min={1}
          style={inputStyle}
          value={rules.combatTimeoutTicks}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null && value >= 1) changeRules({ combatTimeoutTicks: Math.round(value) });
          }}
        />
      </Field>

      <Field label="Stand still after combat (ticks)">
        <input
          type="number"
          min={0}
          style={inputStyle}
          value={rules.postCombatIdleTicks}
          onChange={(event) => {
            const value = toNumber(event.target.value);
            if (value !== null && value >= 0) changeRules({ postCombatIdleTicks: Math.round(value) });
          }}
        />
      </Field>

      <Field label="Players processed before NPCs">
        <input
          type="checkbox"
          checked={rules.playersBeforeNpcs}
          onChange={(event) => changeRules({ playersBeforeNpcs: event.target.checked })}
        />
      </Field>

      <Field label="Reshuffle player PIDs (100–150 ticks)">
        <input
          type="checkbox"
          checked={rules.shufflePids}
          onChange={(event) => changeRules({ shufflePids: event.target.checked })}
        />
      </Field>

      <span style={{ color: colors.textFaint, fontFamily: fontSerif, fontSize: '0.75rem' }}>
        One tick is {SERVER_TICK_MS} ms. Blockers re-set the block flag on their tile every tick, in PID order.
      </span>
    </div>
  );
}
