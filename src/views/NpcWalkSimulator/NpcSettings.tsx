import {
  AGGRESSION_RANGE_OVER_MAX_RANGE,
  DEFAULT_WANDER_RANGE,
  KNIGHT_RESPAWN_TICKS,
  MAX_RANGE_OVER_WANDER_RANGE,
  SERVER_TICK_MS,
} from '../../simulator/rules';
import type { NpcSetup, SimulationSetup } from '../../simulator/simulation';
import type { NpcOverlayVisibility } from './drawSimulation';
import { withNpcTarget } from './editorTools';
import { MAX_LABEL_LENGTH } from './labels';
import { Field, NumberField, SectionTitle, ToggleSwitch } from './settingsFields';
import { describePlayer, fieldInputStyle, smallButtonStyle } from './settingsHelpers';

const TICKS_PER_SECOND = 1000 / SERVER_TICK_MS;

interface Props {
  setup: SimulationSetup;
  npcIndex: number;
  overlays: NpcOverlayVisibility;
  onSelectNpc: (index: number) => void;
  onRemoveNpc: () => void;
  onOverlaysChange: (patch: Partial<NpcOverlayVisibility>) => void;
  onSetupChange: (next: SimulationSetup) => void;
}

export default function NpcSettings({ setup, npcIndex, overlays, onSelectNpc, onRemoveNpc, onOverlaysChange, onSetupChange }: Props) {
  const npc = setup.npcs[npcIndex];
  const wanderRange = npc.wanderRange ?? DEFAULT_WANDER_RANGE;
  const maxRange = npc.maxRange ?? wanderRange + MAX_RANGE_OVER_WANDER_RANGE;
  const aggressionRange = npc.aggressionRange ?? maxRange + AGGRESSION_RANGE_OVER_MAX_RANGE;

  function changeNpc(patch: Partial<NpcSetup>) {
    onSetupChange({ ...setup, npcs: setup.npcs.map((existing, index) => (index === npcIndex ? { ...existing, ...patch } : existing)) });
  }

  return (
    <>
      <Field label="Selected NPC">
        <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          <select style={{ ...fieldInputStyle, width: 'auto' }} value={npcIndex} onChange={(event) => onSelectNpc(Number(event.target.value))}>
            {setup.npcs.map((_, index) => (
              <option key={index} value={index}>
                NPC {index}
              </option>
            ))}
          </select>
          <button
            type="button"
            style={smallButtonStyle}
            disabled={setup.npcs.length <= 1}
            title="Removes the selected NPC. Players splashing it stop attacking."
            onClick={onRemoveNpc}
          >
            Remove
          </button>
        </span>
      </Field>

      <Field label="Label">
        <input
          type="text"
          placeholder="Shown on the NPC"
          maxLength={MAX_LABEL_LENGTH}
          style={{ ...fieldInputStyle, width: 130 }}
          value={npc.label ?? ''}
          onChange={(event) => changeNpc({ label: event.target.value === '' ? undefined : event.target.value })}
        />
      </Field>

      <SectionTitle
        help="Orange dashes are the wander range, yellow dots the max range and red dots the aggression range (a plus shape: one tile past the max range straight out from each side, no corners). A tinted tile in the NPC's colour is the destination it rolled."
      >
        Display
      </SectionTitle>
      <ToggleSwitch label="Wander range" checked={overlays.wanderRange} onChange={(checked) => onOverlaysChange({ wanderRange: checked })} />
      <ToggleSwitch label="Max range" checked={overlays.maxRange} onChange={(checked) => onOverlaysChange({ maxRange: checked })} />
      <ToggleSwitch label="Aggression range" checked={overlays.aggressionRange} onChange={(checked) => onOverlaysChange({ aggressionRange: checked })} />
      <ToggleSwitch label="Destination tile" checked={overlays.destination} onChange={(checked) => onOverlaysChange({ destination: checked })} />
      <SectionTitle help="These belong to the selected NPC. Ranges are measured from its spawn. Continually chases: holds aggro on that player while it is inside the NPC's aggression range and chases it with no attack needed; outside that range the NPC wanders as normal.">Rules</SectionTitle>
      <NumberField
        label="Wander range (tiles)"
        value={wanderRange}
        min={0}
        max={15}
        onChange={(value) => changeNpc({ wanderRange: value, maxRange: undefined, aggressionRange: undefined })}
      />
      <NumberField
        label="Max range (tiles)"
        value={maxRange}
        min={0}
        max={20}
        onChange={(value) => changeNpc({ maxRange: value, aggressionRange: undefined })}
      />
      <NumberField label="Aggression range (tiles)" value={aggressionRange} min={0} max={21} onChange={(value) => changeNpc({ aggressionRange: value })} />
      <Field label="Continually chases">
        <select
          style={{ ...fieldInputStyle, width: 'auto' }}
          value={npc.targetPlayerId ?? ''}
          onChange={(event) => onSetupChange(withNpcTarget(setup, npcIndex, event.target.value === '' ? null : Number(event.target.value)))}
        >
          <option value="">Nobody</option>
          {setup.players.map((player, index) => (
            <option key={index} value={index}>
              {describePlayer(player, index)}
            </option>
          ))}
        </select>
      </Field>
      <NumberField
        label="Respawn delay (s)"
        value={Math.round((npc.respawnDelayTicks ?? KNIGHT_RESPAWN_TICKS) / TICKS_PER_SECOND)}
        min={1}
        onChange={(value) => changeNpc({ respawnDelayTicks: Math.round(value * TICKS_PER_SECOND) })}
      />
    </>
  );
}
