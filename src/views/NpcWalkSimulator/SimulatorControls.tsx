import { SERVER_TICK_MS, WANDER_CHANCE_COMPOUNDED, WANDER_CHANCE_NAIVE } from '../../simulator/rules';
import type { WalkRules } from '../../simulator/rules';
import type { SimulationSetup } from '../../simulator/simulation';
import { colors, fontSerif } from '../../theme';
import { Field, NumberField, ToggleSwitch } from './settingsFields';
import { fieldInputStyle, smallButtonStyle, toNumber } from './settingsHelpers';

interface Props {
  setup: SimulationSetup;
  rules: WalkRules;
  onSetupChange: (next: SimulationSetup) => void;
}

export default function SimulatorControls({ setup, rules, onSetupChange }: Props) {
  function changeRules(patch: Partial<WalkRules>) {
    onSetupChange({ ...setup, rules: { ...setup.rules, ...patch } });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      <Field label="Wander chance per tick">
        <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <input
            type="number"
            min={0}
            max={1}
            step={0.01}
            style={{ ...fieldInputStyle, width: 64 }}
            value={rules.moveChancePerTick}
            onChange={(event) => {
              const value = toNumber(event.target.value);
              if (value !== null) changeRules({ moveChancePerTick: Math.max(0, Math.min(1, value)) });
            }}
          />
          <button type="button" style={smallButtonStyle} onClick={() => changeRules({ moveChancePerTick: WANDER_CHANCE_COMPOUNDED })}>
            26%
          </button>
          <button type="button" style={smallButtonStyle} onClick={() => changeRules({ moveChancePerTick: WANDER_CHANCE_NAIVE })}>
            30%
          </button>
        </span>
      </Field>

      <ToggleSwitch label="Roll while already moving" checked={rules.rollWhileMoving} onChange={(checked) => changeRules({ rollWhileMoving: checked })} />

      <NumberField label="Despawn after blocked (t)" value={rules.stuckDespawnTicks} min={1} onChange={(value) => changeRules({ stuckDespawnTicks: value })} />
      <NumberField label="In combat for (ticks) after a hit" value={rules.combatTimeoutTicks} min={1} onChange={(value) => changeRules({ combatTimeoutTicks: value })} />
      <NumberField label="Stand still after combat (ticks)" value={rules.postCombatIdleTicks} min={0} onChange={(value) => changeRules({ postCombatIdleTicks: value })} />

      <ToggleSwitch label="Players processed before NPCs" checked={rules.playersBeforeNpcs} onChange={(checked) => changeRules({ playersBeforeNpcs: checked })} />
      <ToggleSwitch label="Reshuffle player PIDs (100–150 ticks)" checked={rules.shufflePids} onChange={(checked) => changeRules({ shufflePids: checked })} />

      <span style={{ color: colors.textFaint, fontFamily: fontSerif, fontSize: '0.75rem' }}>
        One tick is {SERVER_TICK_MS} ms. Blockers re-set the block flag on their tile every tick, in PID order. Ranges, the target and
        respawn delay belong to each NPC: pick the NPC tool to edit them.
      </span>
    </div>
  );
}
