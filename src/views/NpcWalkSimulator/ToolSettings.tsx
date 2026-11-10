import type { ReactNode } from 'react';
import type { DiagonalSwing, DoorSwing } from '../../simulator/grid';
import type { SimulationSetup } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';
import { colors, fontSerif } from '../../theme';
import type { NpcOverlayVisibility } from './drawSimulation';
import { addActionError, nextDiagonalSwing, removeActionError, withPlayerAttack, withSwampbark, withoutNpcAction, withoutPlayer, withoutPlayerAction } from './editorTools';
import MaterialIcon from './MaterialIcon';
import NpcSettings from './NpcSettings';
import { describeSelectable } from './selection';
import type { Selectable } from './selection';
import { MAX_LABEL_LENGTH, withNpcLabel, withPlayerLabel, withoutTileLabel } from './labels';
import { groupOfTool, variantOfTool } from './sceneTools';
import type { SceneToolId } from './sceneTools';
import { Field, HelpTip, SectionTitle, ToggleSwitch } from './settingsFields';
import { describePlayer, fieldInputStyle, smallButtonStyle } from './settingsHelpers';

export type DoorSwingChoice = Required<DoorSwing>;

const DIAGONAL_SWING_ARROWS: Record<DiagonalSwing, string> = { down: '↓', left: '←', up: '↑', right: '→' };

const MAX_LISTED_SELECTION = 8;
const MAX_LISTED_LABELS = 8;

interface PathStep {
  tick: number;
  to: Tile;
}

interface PathSettingsProps {
  actorLabel: string | null;
  steps: ReadonlyArray<PathStep & { removeError: string | null; onRemove: () => void }>;
  tick: number;
  currentTick: number;
  onTickChange: (tick: number) => void;
  walkLive?: { enabled: boolean; onChange: (enabled: boolean) => void };
}

function PathSettings({ actorLabel, steps, tick, currentTick, onTickChange, walkLive }: PathSettingsProps) {
  return (
    <>
      <SectionTitle help={actorLabel === null ? undefined : `Click a tile to add a walk for ${actorLabel} on the chosen tick; each click moves the next walk one tick later.`}>
        Path
      </SectionTitle>
      {actorLabel === null ? (
        <span style={{ color: colors.textFaint, fontSize: '0.82rem' }}>Select who should walk first.</span>
      ) : (
        <>
          <Field label={`Walks start on tick (now ${currentTick})`}>
            <input
              type="number"
              min={1}
              style={fieldInputStyle}
              value={tick}
              onChange={(event) => onTickChange(Math.max(1, Math.round(Number(event.target.value)) || 1))}
            />
          </Field>
          {walkLive && (
            <ToggleSwitch
              label="Walk now (this run only)"
              checked={walkLive.enabled}
              onChange={walkLive.onChange}
              title="Sends the player walking in the current run without adding it to the saved path"
            />
          )}
          {steps.length === 0 && <span style={{ color: colors.textFaint, fontSize: '0.82rem' }}>No walks yet.</span>}
          {steps.map((step) => (
            <div key={`${step.tick}-${step.to.x}-${step.to.y}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', color: colors.textMuted }}>
              <span style={{ color: step.tick <= currentTick ? colors.textFaint : colors.text }}>
                Tick {step.tick}: walk to ({step.to.x}, {step.to.y})
              </span>
              <button type="button" style={smallButtonStyle} disabled={step.removeError !== null} title={step.removeError ?? 'Remove this walk'} onClick={step.onRemove}>
                Remove
              </button>
            </div>
          ))}
        </>
      )}
    </>
  );
}

interface Props {
  tool: SceneToolId;
  setup: SimulationSetup;
  currentTick: number;
  selection: ReadonlyArray<Selectable>;
  onDeleteSelection: () => void;
  npcIndex: number;
  onSelectNpc: (index: number) => void;
  onRemoveNpc: () => void;
  overlays: NpcOverlayVisibility;
  onOverlaysChange: (patch: Partial<NpcOverlayVisibility>) => void;
  doorSwing: DoorSwingChoice;
  onDoorSwingChange: (swing: DoorSwingChoice) => void;
  diagonalSwing: DiagonalSwing;
  onDiagonalSwingChange: (swing: DiagonalSwing) => void;
  onRotate: () => void;
  selectedPlayerIndex: number | null;
  onSelectPlayer: (index: number | null) => void;
  playerSpeed: 1 | 2 | null;
  onTogglePlayerSpeed: () => void;
  onTogglePlayerTrueTile: (shown: boolean) => void;
  pathTick: number;
  onPathTickChange: (tick: number) => void;
  walkNow: boolean;
  onWalkNowChange: (enabled: boolean) => void;
  onSetupChange: (next: SimulationSetup) => void;
  labelText: string;
  onLabelTextChange: (text: string) => void;
}

function LabelRow({ where, text, onRemove }: { where: string; text: string; onRemove: () => void }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', color: colors.textMuted }}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={text}>
        {where}: {text === '' ? '(empty)' : text}
      </span>
      <button type="button" style={smallButtonStyle} onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

function Section({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>{children}</div>;
}

export default function ToolSettings(props: Props) {
  const { tool, setup, currentTick, selection, onSetupChange } = props;
  const group = groupOfTool(tool);
  const variant = variantOfTool(tool);

  function renderBody() {
    switch (tool) {
      case 'select':
      case 'move':
        return (
          <>
            <SectionTitle>Selection</SectionTitle>
            {(
              <>
                {selection.slice(0, MAX_LISTED_SELECTION).map((item) => (
                  <span key={describeSelectable(item)} style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
                    {describeSelectable(item)}
                  </span>
                ))}
                {selection.length > MAX_LISTED_SELECTION && (
                  <span style={{ color: colors.textFaint, fontSize: '0.82rem' }}>and {selection.length - MAX_LISTED_SELECTION} more</span>
                )}
                <button type="button" style={smallButtonStyle} onClick={props.onDeleteSelection}>
                  Delete {selection.length === 1 ? 'selected' : `${selection.length} selected`} (Del)
                </button>
              </>
            )}
          </>
        );
      case 'label': {
        const tileLabels = setup.tileLabels ?? [];
        const npcLabels = setup.npcs.flatMap((npc, index) => (npc.label ? [{ index, text: npc.label }] : []));
        const playerLabels = setup.players.flatMap((player, index) => (player.label ? [{ index, text: player.label }] : []));
        const creatureLabelCount = npcLabels.length + playerLabels.length;
        return (
          <>
            <SectionTitle help="Click a tile, an NPC or a player to give it this text. Labels of up to three characters are always shown; longer ones appear when you hover. The text can be empty for a plain tile marker. Clicking a tile again with the same text removes its label. Shift + click labels the tile under an NPC or player instead of the creature.">
              New label
            </SectionTitle>
            <input
              type="text"
              aria-label="Label text"
              placeholder="Text, may be empty"
              maxLength={MAX_LABEL_LENGTH}
              style={{ ...fieldInputStyle, width: '100%', boxSizing: 'border-box' }}
              value={props.labelText}
              onChange={(event) => props.onLabelTextChange(event.target.value)}
            />
            <SectionTitle>Labels</SectionTitle>
            {tileLabels.length + creatureLabelCount === 0 && <span style={{ color: colors.textFaint, fontSize: '0.82rem' }}>No labels yet.</span>}
            {npcLabels.slice(0, MAX_LISTED_LABELS).map(({ index, text }) => (
              <LabelRow key={`npc-${index}`} where={`NPC ${index}`} text={text} onRemove={() => onSetupChange(withNpcLabel(setup, index, ''))} />
            ))}
            {playerLabels.slice(0, Math.max(0, MAX_LISTED_LABELS - npcLabels.length)).map(({ index, text }) => (
              <LabelRow key={`player-${index}`} where={`Player ${index}`} text={text} onRemove={() => onSetupChange(withPlayerLabel(setup, index, ''))} />
            ))}
            {tileLabels.slice(0, Math.max(0, MAX_LISTED_LABELS - creatureLabelCount)).map((label) => (
              <LabelRow key={`${label.x},${label.y}`} where={`(${label.x}, ${label.y})`} text={label.text} onRemove={() => onSetupChange(withoutTileLabel(setup, label))} />
            ))}
            {tileLabels.length + creatureLabelCount > MAX_LISTED_LABELS && (
              <span style={{ color: colors.textFaint, fontSize: '0.82rem' }}>and {tileLabels.length + creatureLabelCount - MAX_LISTED_LABELS} more</span>
            )}
          </>
        );
      }
      case 'door':
        return (
          <>
            <SectionTitle>New doors</SectionTitle>
            <ToggleSwitch
              label="Hinge at the north / east end"
              checked={props.doorSwing.hingeAtEnd}
              onChange={(checked) => props.onDoorSwingChange({ ...props.doorSwing, hingeAtEnd: checked })}
              title="Which end of the door its hinge is on. The door swings about this end."
            />
            <ToggleSwitch
              label="Opens toward north / east"
              checked={props.doorSwing.swingsHigh}
              onChange={(checked) => props.onDoorSwingChange({ ...props.doorSwing, swingsHigh: checked })}
              title="Which side of the door's edge it swings open into. It only opens this way."
            />
            <Field label="Diagonal doors open">
              <button
                type="button"
                style={smallButtonStyle}
                title="Diagonal doors block a whole tile. Open, they swing 90 degrees into the tile above, below, left or right of where they closed."
                onClick={() => props.onDiagonalSwingChange(nextDiagonalSwing(props.diagonalSwing))}
              >
                {DIAGONAL_SWING_ARROWS[props.diagonalSwing]} {props.diagonalSwing}
              </button>
            </Field>
            <button type="button" style={{ ...smallButtonStyle, display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }} onClick={props.onRotate}>
              <MaterialIcon name="rotate_right" size={16} />
              Rotate door (R)
            </button>
          </>
        );
      case 'npc':
      case 'npc-spawn':
      case 'npc-target':
      case 'npc-path': {
        const npc = setup.npcs[props.npcIndex];
        const walks = (npc.actions ?? []).map((action) => ({
          tick: action.tick,
          to: action.to,
          removeError: null,
          onRemove: () => onSetupChange(withoutNpcAction(setup, props.npcIndex, action)),
        }));
        return (
          <>
            {tool === 'npc-path' && (
              <PathSettings
                actorLabel={`NPC ${props.npcIndex}`}
                steps={walks}
                tick={props.pathTick}
                currentTick={currentTick}
                onTickChange={props.onPathTickChange}
              />
            )}
            <SectionTitle>NPC settings</SectionTitle>
            <NpcSettings
              setup={setup}
              npcIndex={props.npcIndex}
              overlays={props.overlays}
              onSelectNpc={props.onSelectNpc}
              onRemoveNpc={props.onRemoveNpc}
              onOverlaysChange={props.onOverlaysChange}
              onSetupChange={onSetupChange}
            />
          </>
        );
      }
      case 'player':
      case 'splasher':
      case 'blocker':
      case 'player-target':
      case 'player-path': {
        const index = props.selectedPlayerIndex;
        const player = index === null ? undefined : setup.players[index];
        const walks =
          index === null || !player
            ? []
            : (player.actions ?? []).flatMap((action) =>
                action.type === 'walk'
                  ? [{ tick: action.tick, to: action.to, removeError: removeActionError(setup, index, action), onRemove: () => onSetupChange(withoutPlayerAction(setup, index, action)) }]
                  : [],
              );
        const walkError = index === null ? null : addActionError(setup, index, { tick: props.pathTick, type: 'walk', to: { x: 0, y: 0 } });
        return (
          <>
            <SectionTitle>Player settings</SectionTitle>
            {(
              <Field label="Selected player">
                <select
                  style={{ ...fieldInputStyle, width: 'auto' }}
                  value={index ?? ''}
                  onChange={(event) => props.onSelectPlayer(event.target.value === '' ? null : Number(event.target.value))}
                >
                  <option value="">None</option>
                  {setup.players.map((candidate, candidateIndex) => (
                    <option key={candidateIndex} value={candidateIndex}>
                      {describePlayer(candidate, candidateIndex)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {player && index !== null && (
              <>
                <Field label="Label">
                  <input
                    type="text"
                    placeholder="Shown on the player"
                    maxLength={MAX_LABEL_LENGTH}
                    style={{ ...fieldInputStyle, width: 130 }}
                    value={player.label ?? ''}
                    onChange={(event) =>
                      onSetupChange({
                        ...setup,
                        players: setup.players.map((existing, playerIndex) =>
                          playerIndex === index ? { ...existing, label: event.target.value === '' ? undefined : event.target.value } : existing,
                        ),
                      })
                    }
                  />
                </Field>
                {props.playerSpeed !== null && (
                  <ToggleSwitch
                    label={props.playerSpeed === 2 ? 'Running (2 tiles per tick)' : 'Walking (1 tile per tick)'}
                    checked={props.playerSpeed === 2}
                    onChange={props.onTogglePlayerSpeed}
                    title="Running covers two tiles per tick, walking one."
                  />
                )}
                <ToggleSwitch
                  label="True tile"
                  checked={Boolean(player.showTrueTile)}
                  onChange={props.onTogglePlayerTrueTile}
                  title="Outlines the tile the game counts the player on. The square slides to it over the tick, so it trails the outline while the player moves."
                />
                {player.kind !== 'blocker' && (
                  <ToggleSwitch
                    label="Swampbark (longer binding spells)"
                    checked={Boolean(player.swampbark)}
                    onChange={(checked) => onSetupChange(withSwampbark(setup, index, checked))}
                    title="Wearing swampbark makes binding spells freeze for 6 ticks longer"
                  />
                )}
                {player.kind !== 'blocker' && (
                  <Field label="Splashes">
                    <select
                      style={{ ...fieldInputStyle, width: 'auto' }}
                      value={player.attack?.npcIndex ?? ''}
                      onChange={(event) => event.target.value !== '' && onSetupChange(withPlayerAttack(setup, index, Number(event.target.value)))}
                    >
                      {!player.attack && <option value="">Nobody</option>}
                      {setup.npcs.map((_, npcIndex) => (
                        <option key={npcIndex} value={npcIndex}>
                          NPC {npcIndex}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                <button type="button" style={smallButtonStyle} onClick={() => onSetupChange(withoutPlayer(setup, index))}>
                  Remove player
                </button>
              </>
            )}
            {tool === 'player-path' && (
              <PathSettings
                actorLabel={player && player.kind !== 'blocker' ? `Player ${index}` : null}
                steps={walks}
                tick={props.pathTick}
                currentTick={currentTick}
                onTickChange={props.onPathTickChange}
                walkLive={{ enabled: props.walkNow, onChange: props.onWalkNowChange }}
              />
            )}
            {tool === 'player-path' && walkError && !props.walkNow && player && player.kind !== 'blocker' && (
              <span style={{ color: colors.dangerText, fontSize: '0.78rem' }}>{walkError}</span>
            )}
          </>
        );
      }
      default:
        return null;
    }
  }

  return (
    <section
      aria-label="Tool settings"
      style={{
        pointerEvents: 'auto',
        width: 290,
        boxSizing: 'border-box',
        background: colors.panel,
        border: `1px solid ${colors.borderStrong}`,
        borderRadius: 14,
        padding: '0.6rem 0.9rem 0.75rem',
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.55)',
      }}
    >
      <Section>
        <h2 style={{ margin: 0, fontFamily: fontSerif, fontSize: '1rem', color: colors.text, display: 'flex', alignItems: 'center', gap: 6 }}>
          <MaterialIcon name={variant.icon} size={20} style={{ color: colors.accentText }} />
          {group.label}: {variant.label}
          <HelpTip>{variant.hint}</HelpTip>
        </h2>
        {renderBody()}
      </Section>
    </section>
  );
}
