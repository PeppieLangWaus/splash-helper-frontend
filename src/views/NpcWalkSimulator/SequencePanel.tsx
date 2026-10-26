import { useState } from 'react';
import type { CSSProperties } from 'react';
import { describeAction } from '../../simulator/actionSequence';
import type { NpcAction, PlayerAction } from '../../simulator/actionSequence';
import { BINDING_SPELLS } from '../../simulator/rules';
import type { BindingSpell } from '../../simulator/rules';
import type { SimulationSetup } from '../../simulator/simulation';
import type { DoorTarget } from '../../simulator/grid';
import type { Tile } from '../../simulator/tile';
import { colors } from '../../theme';
import {
  addActionError,
  addNpcActionError,
  removeActionError,
  withNpcAction,
  withPlayerAction,
  withSwampbark,
  withoutNpcAction,
  withoutPlayerAction,
} from './editorTools';
import { buttonStyle, smallInputStyle } from './uiStyles';

const rowStyle: CSSProperties = { display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' };
const labelStyle: CSSProperties = { color: colors.textMuted, fontSize: '0.85rem' };
const hintStyle: CSSProperties = { color: colors.textFaint, fontSize: '0.78rem', lineHeight: 1.5 };

type ActionKind = 'attack' | 'shove' | 'walk' | 'open-door' | 'close-door' | BindingSpell;
export type PickMode = 'walk' | 'door';

interface Props {
  setup: SimulationSetup;
  currentTick: number;
  walkTarget: Tile | null;
  doorTarget: DoorTarget | null;
  picking: PickMode | null;
  onPick: (mode: PickMode | null) => void;
  onSetupChange: (next: SimulationSetup) => void;
}

interface Actor {
  kind: 'player' | 'npc';
  index: number;
}

const actorKey = ({ kind, index }: Actor) => `${kind}:${index}`;

function describeNpc(setup: SimulationSetup, index: number): string {
  const { spawn } = setup.npcs[index];
  return `NPC ${index} spawning at (${spawn.x}, ${spawn.y})`;
}

function candidateFor(
  kind: ActionKind,
  tick: number,
  npcIndex: number,
  walkTarget: Tile | null,
  doorTarget: DoorTarget | null,
): PlayerAction | null {
  if (kind === 'walk') return walkTarget ? { tick, type: 'walk', to: walkTarget } : null;
  if (kind === 'open-door' || kind === 'close-door') {
    if (!doorTarget) return null;
    const open = kind === 'open-door';
    return doorTarget.kind === 'edge' ? { tick, type: 'door', door: doorTarget.door, open } : { tick, type: 'diagonal-door', tile: doorTarget.tile, open };
  }
  if (kind === 'attack' || kind === 'shove') return { tick, type: kind, npcIndex };
  return { tick, type: 'binding', spell: kind, npcIndex };
}

function describeDoorTarget(target: DoorTarget): string {
  return target.kind === 'edge'
    ? `door (${target.door.x}, ${target.door.y}) ${target.door.side}`
    : `diagonal door (${target.tile.x}, ${target.tile.y})`;
}

function describePlayer(setup: SimulationSetup, index: number): string {
  const { tile, attack } = setup.players[index];
  return `Player ${index} at (${tile.x}, ${tile.y})${attack ? ' · splasher' : ''}`;
}

export default function SequencePanel({ setup, currentTick, walkTarget, doorTarget, picking, onPick, onSetupChange }: Props) {
  const [chosenKey, setChosenKey] = useState('player:0');
  const [tick, setTick] = useState(1);
  const [chosenKind, setChosenKind] = useState<ActionKind>('attack');
  const [npcIndex, setNpcIndex] = useState(0);

  const actors: Actor[] = [
    ...setup.players.flatMap((player, index): Actor[] => (player.kind === 'blocker' ? [] : [{ kind: 'player', index }])),
    ...setup.npcs.map((_, index): Actor => ({ kind: 'npc', index })),
  ];
  const actor = actors.find((candidate) => actorKey(candidate) === chosenKey) ?? actors[0];
  const isNpc = actor.kind === 'npc';
  const kind: ActionKind = isNpc ? 'walk' : chosenKind;

  const actions: PlayerAction[] = isNpc ? (setup.npcs[actor.index].actions ?? []) : (setup.players[actor.index].actions ?? []);
  const startingAttack = isNpc ? undefined : setup.players[actor.index].attack;
  const targetNpc = Math.min(npcIndex, setup.npcs.length - 1);
  const candidate = candidateFor(kind, tick, targetNpc, walkTarget, doorTarget);

  function addError(action: PlayerAction): string | null {
    if (isNpc) return action.type === 'walk' ? addNpcActionError(setup, actor.index, action) : 'NPCs can only walk.';
    return addActionError(setup, actor.index, action);
  }

  function removeError(action: PlayerAction): string | null {
    return isNpc ? null : removeActionError(setup, actor.index, action);
  }

  const needsDoor = kind === 'open-door' || kind === 'close-door';
  const candidateError = candidate ? addError(candidate) : needsDoor ? 'Pick a door.' : 'Pick a tile to walk to.';

  function addCandidate() {
    if (!candidate || candidateError) return;
    if (isNpc && candidate.type === 'walk') onSetupChange(withNpcAction(setup, actor.index, candidate as NpcAction));
    else onSetupChange(withPlayerAction(setup, actor.index, candidate));
  }

  function removeAction(action: PlayerAction) {
    if (isNpc && action.type === 'walk') onSetupChange(withoutNpcAction(setup, actor.index, action));
    else onSetupChange(withoutPlayerAction(setup, actor.index, action));
  }

  return (
    <>
      <label style={{ ...labelStyle, ...rowStyle }}>
        Actor
        <select
          style={{ ...smallInputStyle, width: 'auto' }}
          value={actorKey(actor)}
          onChange={(event) => setChosenKey(event.target.value)}
        >
          {actors.map((entry) => (
            <option key={actorKey(entry)} value={actorKey(entry)}>
              {entry.kind === 'npc' ? describeNpc(setup, entry.index) : describePlayer(setup, entry.index)}
            </option>
          ))}
        </select>
      </label>

      {!isNpc && (
        <label style={{ ...labelStyle, ...rowStyle }} title="Wearing swampbark makes binding spells freeze for 6 ticks longer">
          <input
            type="checkbox"
            checked={Boolean(setup.players[actor.index].swampbark)}
            onChange={(event) => onSetupChange(withSwampbark(setup, actor.index, event.target.checked))}
          />
          Swampbark (longer binding spells)
        </label>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
        {startingAttack && <span style={hintStyle}>Starts out attacking NPC {startingAttack.npcIndex}. Walk to cancel it.</span>}
        {actions.length === 0 && (
          <span style={hintStyle}>{isNpc ? 'No actions: the NPC just wanders and reacts to combat.' : 'No actions: the player does only what the scene gives it.'}</span>
        )}
        {actions.map((action) => {
          const blockedReason = removeError(action);
          return (
            <div key={`${action.tick}-${action.type}`} style={{ ...rowStyle, justifyContent: 'space-between', fontSize: '0.85rem' }}>
              <span style={{ color: action.tick <= currentTick ? colors.textFaint : colors.text }}>
                Tick {action.tick}: {describeAction(action)}
              </span>
              <button
                type="button"
                style={{ ...buttonStyle(false), padding: '0.1rem 0.5rem' }}
                disabled={blockedReason !== null}
                title={blockedReason ?? 'Remove this action'}
                onClick={() => removeAction(action)}
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>

      <div style={rowStyle}>
        <label style={labelStyle}>
          Tick{' '}
          <input
            type="number"
            min={1}
            style={{ ...smallInputStyle, width: 70 }}
            value={tick}
            onChange={(event) => setTick(Math.max(1, Math.round(Number(event.target.value)) || 1))}
          />
        </label>
        {isNpc ? (
          <span style={labelStyle}>Walk to</span>
        ) : (
          <select
            aria-label="Action"
            style={{ ...smallInputStyle, width: 'auto' }}
            value={kind}
            onChange={(event) => setChosenKind(event.target.value as ActionKind)}
          >
            <option value="attack">Attack</option>
            <option value="shove">Shove (dragon spear)</option>
            {Object.entries(BINDING_SPELLS).map(([spell, { label, freezeTicks, swampbarkFreezeTicks }]) => (
              <option key={spell} value={spell}>
                {label} ({freezeTicks} / {swampbarkFreezeTicks} ticks)
              </option>
            ))}
            <option value="open-door">Open door</option>
            <option value="close-door">Close door</option>
            <option value="walk">Walk to</option>
          </select>
        )}
        {needsDoor ? (
          <button
            type="button"
            style={buttonStyle(picking === 'door')}
            title="Then click a door (closed or open) on the map"
            onClick={() => onPick(picking === 'door' ? null : 'door')}
          >
            {picking === 'door' ? 'Click a door…' : doorTarget ? describeDoorTarget(doorTarget) : 'Pick door'}
          </button>
        ) : kind !== 'walk' ? (
          <select
            aria-label="Target NPC"
            style={{ ...smallInputStyle, width: 'auto' }}
            value={targetNpc}
            onChange={(event) => setNpcIndex(Number(event.target.value))}
          >
            {setup.npcs.map((_, index) => (
              <option key={index} value={index}>
                NPC {index}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            style={buttonStyle(picking === 'walk')}
            title="Then click a tile on the map"
            onClick={() => onPick(picking === 'walk' ? null : 'walk')}
          >
            {picking === 'walk' ? 'Click a tile…' : walkTarget ? `(${walkTarget.x}, ${walkTarget.y})` : 'Pick tile'}
          </button>
        )}
        <button type="button" style={buttonStyle(false)} disabled={candidateError !== null} onClick={addCandidate}>
          Add
        </button>
      </div>
      {candidateError && candidate && <span style={{ ...hintStyle, color: colors.dangerText }}>{candidateError}</span>}

      <span style={hintStyle}>
        Actions run on their tick, before that player or NPC moves; tick 1 is the first tick after Reset. An attack stops the player and the
        first spell lands the next tick, then it keeps casting until the player walks, so a second attack cannot start while one is
        going. A shove (the dragon spear special) walks the player next to the NPC, pushes it one tile straight back and stuns it for 5
        ticks; the player is busy for 5 ticks, and an NPC that is stunned, still immune or larger than one tile cannot be shoved. Bind, Snare and Entangle freeze the NPC in place once the player is in range with line of sight (the ticks shown are without / with swampbark), and a frozen NPC cannot be frozen again. A spell takes one tick to cast, so the player can walk or click on the next tick; its attack speed of 5 ticks only delays the next spell or attack.
        Walking cancels the autocast (a spell due that tick still lands) and can redirect a walk in progress. An NPC walks to
        the tile by its usual simple pathing, then goes back to wandering; it ignores the order while it is in combat or despawned.
      </span>
    </>
  );
}
