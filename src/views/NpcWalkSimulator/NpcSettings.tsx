import { useEffect, useRef, useState } from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { colors } from '../../theme';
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
import { DEFAULT_NPC_COLOR, NPC_PRESETS, activeNpcPreset, npcColorOf, withNpcColor, withNpcPreset } from './npcPresets';
import { Field, NumberField, SectionTitle, ToggleSwitch } from './settingsFields';
import { describePlayer, fieldInputStyle, smallButtonStyle } from './settingsHelpers';

const TICKS_PER_SECOND = 1000 / SERVER_TICK_MS;
const SWATCH_SIZE = 18;

const activeButtonStyle = { ...smallButtonStyle, background: colors.accent, border: `1px solid ${colors.accent}`, color: '#fff' };

function NpcColorField({ color, onChange }: { color: string; onChange: (color: string | undefined) => void }) {
  const [draft, setDraft] = useState<{ forColor: string; text: string } | null>(null);
  const pendingDraft = useRef<{ forColor: string; text: string } | null>(null);
  const latest = useRef({ color, onChange });
  useEffect(() => {
    latest.current = { color, onChange };
  });
  const shown = draft?.forColor === color ? draft.text : color;

  function changeDraft(text: string) {
    pendingDraft.current = { forColor: color, text };
    setDraft(pendingDraft.current);
  }

  function commitDraft() {
    const pending = pendingDraft.current;
    pendingDraft.current = null;
    setDraft(null);
    if (pending && pending.forColor === latest.current.color && pending.text !== latest.current.color) {
      latest.current.onChange(pending.text === DEFAULT_NPC_COLOR ? undefined : pending.text);
    }
  }

  useEffect(() => {
    const releaseEvents = ['mouseup', 'touchend'] as const;
    releaseEvents.forEach((name) => document.addEventListener(name, commitDraft));
    return () => releaseEvents.forEach((name) => document.removeEventListener(name, commitDraft));
  }, []);

  return (
    <Field groupsControls label="Colour" help="The colour of this NPC's circle, wander range and destination tile. Drag in the picker, type a hex colour and click away, or pick a preset colour.">
      <span style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
        <HexColorPicker
          color={shown}
          onChange={changeDraft}
          onKeyUp={commitDraft}
          style={{ width: '100%', height: 130 }}
        />
        <span style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
          {NPC_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={`${preset.label} colour`}
              aria-label={`Use the ${preset.label} colour`}
              onClick={() => onChange(preset.color === DEFAULT_NPC_COLOR ? undefined : preset.color)}
              style={{
                width: SWATCH_SIZE,
                height: SWATCH_SIZE,
                padding: 0,
                borderRadius: '50%',
                background: preset.color,
                border: `2px solid ${preset.color === color ? colors.text : colors.borderStrong}`,
                cursor: 'pointer',
              }}
            />
          ))}
          <HexColorInput
            color={shown}
            onChange={changeDraft}
            onBlur={commitDraft}
            prefixed
            aria-label="NPC colour as hex"
            style={{ ...fieldInputStyle, width: 80, fontFamily: 'monospace' }}
          />
        </span>
      </span>
    </Field>
  );
}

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

      <Field
        label="Preset"
        help="Static: every range 0, so it never moves. Default: wander range 5. Knight: wander range 15. A preset also sets the colour, and you can still change any range or the colour afterwards."
      >
        <span style={{ display: 'flex', gap: '0.35rem' }}>
          {NPC_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              style={activeNpcPreset(npc) === preset.id ? activeButtonStyle : smallButtonStyle}
              onClick={() => onSetupChange(withNpcPreset(setup, npcIndex, preset.id))}
            >
              {preset.label}
            </button>
          ))}
        </span>
      </Field>
      <NpcColorField color={npcColorOf(npc)} onChange={(color) => onSetupChange(withNpcColor(setup, npcIndex, color))} />

      <SectionTitle
        help="Dashes in the NPC's colour are the wander range, yellow dots the max range and red dots the aggression range (a plus shape: one tile past the max range straight out from each side, no corners). A tinted tile in the NPC's colour is the destination it rolled."
      >
        Display
      </SectionTitle>
      <ToggleSwitch label="Wander range" checked={overlays.wanderRange} onChange={(checked) => onOverlaysChange({ wanderRange: checked })} />
      <ToggleSwitch label="Max range" checked={overlays.maxRange} onChange={(checked) => onOverlaysChange({ maxRange: checked })} />
      <ToggleSwitch label="Aggression range" checked={overlays.aggressionRange} onChange={(checked) => onOverlaysChange({ aggressionRange: checked })} />
      <ToggleSwitch label="Destination tile" checked={overlays.destination} onChange={(checked) => onOverlaysChange({ destination: checked })} />
      <ToggleSwitch label="Path" checked={overlays.path} onChange={(checked) => onOverlaysChange({ path: checked })} />
      <ToggleSwitch label="Despawn timer" checked={overlays.despawnTimer} onChange={(checked) => onOverlaysChange({ despawnTimer: checked })} />
      <ToggleSwitch
        label="True tile"
        checked={overlays.trueTile}
        onChange={(checked) => onOverlaysChange({ trueTile: checked })}
        title="Outlines the tile the game counts the NPC on. The circle slides to it over the tick, so it trails the outline while the NPC walks."
      />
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
