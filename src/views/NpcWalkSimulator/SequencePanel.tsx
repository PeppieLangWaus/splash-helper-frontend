import { useState } from 'react';
import type { CSSProperties } from 'react';
import { describeAction } from '../../simulator/actionSequence';
import type { PlayerAction } from '../../simulator/actionSequence';
import type { SimulationSetup } from '../../simulator/simulation';
import { colors } from '../../theme';
import { removeActionError, withoutNpcAction, withoutPlayerAction } from './editorTools';
import MaterialIcon from './MaterialIcon';
import { actorLabel } from './sequencerMenu';
import type { SequencerActor } from './sequencerMenu';
import { HelpTip } from './settingsFields';

const hintStyle: CSSProperties = { color: colors.textFaint, fontSize: '0.78rem', lineHeight: 1.5 };
const headingStyle: CSSProperties = { color: colors.textMuted, fontSize: '0.85rem', fontWeight: 700 };

interface Props {
  setup: SimulationSetup;
  currentTick: number;
  onSetupChange: (next: SimulationSetup) => void;
  onSeekToTick: (tick: number) => void;
  /** Set while the steps panel is open: clicking an action then adds a step at its tick. */
  onAddStep?: (tick: number, text: string) => void;
}

interface ActionRowProps {
  action: PlayerAction;
  hasHappened: boolean;
  blockedReason: string | null;
  isAddingStep: boolean;
  onSeek: () => void;
  onRemove: () => void;
}

function ActionRow({ action, hasHappened, blockedReason, isAddingStep, onSeek, onRemove }: ActionRowProps) {
  const [isActive, setIsActive] = useState(false);
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.85rem', minHeight: 26 }}
      onMouseEnter={() => setIsActive(true)}
      onMouseLeave={() => setIsActive(false)}
      onFocus={() => setIsActive(true)}
      onBlur={() => setIsActive(false)}
    >
      <button
        type="button"
        title={isAddingStep ? `Add a step at tick ${action.tick}` : `Go to tick ${action.tick}`}
        onClick={onSeek}
        style={{
          flex: 1,
          background: 'transparent',
          border: 'none',
          padding: 0,
          font: 'inherit',
          textAlign: 'left',
          cursor: 'pointer',
          color: hasHappened ? colors.textFaint : colors.text,
          textDecoration: isActive ? 'underline' : 'none',
        }}
      >
        Tick {action.tick}: {describeAction(action)}
      </button>
      <button
        type="button"
        aria-label={`Remove: ${describeAction(action)}`}
        title={blockedReason ?? 'Remove this action'}
        disabled={blockedReason !== null}
        onClick={onRemove}
        style={{
          display: 'inline-flex',
          background: 'transparent',
          border: 'none',
          borderRadius: 4,
          padding: 2,
          color: blockedReason ? colors.textFaint : colors.dangerText,
          cursor: blockedReason ? 'not-allowed' : 'pointer',
          opacity: isActive ? 1 : 0,
        }}
      >
        <MaterialIcon name="delete" size={18} />
      </button>
    </div>
  );
}

export default function SequencePanel({ setup, currentTick, onSetupChange, onSeekToTick, onAddStep }: Props) {
  const actors: SequencerActor[] = [
    ...setup.players.flatMap((player, index): SequencerActor[] => (player.kind === 'blocker' ? [] : [{ kind: 'player', index }])),
    ...setup.npcs.map((_, index): SequencerActor => ({ kind: 'npc', index })),
  ];

  const actionsOf = ({ kind, index }: SequencerActor): PlayerAction[] =>
    (kind === 'npc' ? setup.npcs[index].actions : setup.players[index].actions) ?? [];
  const startingAttackOf = ({ kind, index }: SequencerActor) => (kind === 'player' ? setup.players[index].attack : undefined);
  const hasEntries = (actor: SequencerActor) => actionsOf(actor).length > 0 || startingAttackOf(actor) !== undefined;

  function removeError(actor: SequencerActor, action: PlayerAction): string | null {
    return actor.kind === 'npc' ? null : removeActionError(setup, actor.index, action);
  }

  function removeAction(actor: SequencerActor, action: PlayerAction) {
    if (actor.kind === 'npc' && action.type === 'walk') onSetupChange(withoutNpcAction(setup, actor.index, action));
    else onSetupChange(withoutPlayerAction(setup, actor.index, action));
  }

  const listed = actors.filter(hasEntries);

  return (
    <>
      <span style={{ ...hintStyle, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
        Right-click a player or NPC to queue an action on the tick shown in the time controls.
        <HelpTip>
          Actions run on their tick, before that player or NPC moves; tick 1 is the first tick after Reset. An attack stops the player and the first spell lands the next tick, then it keeps casting until the player walks, so a second attack cannot start while one is going. A shove (the dragon spear special) walks the player next to the NPC, pushes it one tile straight back and stuns it for 5 ticks; the player is busy for 5 ticks, and an NPC that is stunned, still immune or larger than one tile cannot be shoved. Bind, Snare and Entangle freeze the NPC in place once the player is in range with line of sight (the ticks shown are with the player's swampbark setting), and a frozen NPC cannot be frozen again. A spell takes one tick to cast, so the player can walk or click on the next tick; its attack speed of 5 ticks only delays the next spell or attack. Attacks, shoves and spells walk the player into range first, and door clicks walk to the door. Walking cancels the autocast (a spell due that tick still lands) and can redirect a walk in progress. An NPC walks to the tile by its usual simple pathing, then goes back to wandering; it ignores the order while it is in combat or despawned.
        </HelpTip>
      </span>

      {onAddStep && <span style={hintStyle}>The steps panel is open: click an action to add a step at its tick.</span>}

      {listed.length === 0 && <span style={hintStyle}>No actions: players do only what the scene gives them, and NPCs just wander and react to combat.</span>}

      {listed.map((actor) => {
        const startingAttack = startingAttackOf(actor);
        return (
          <div key={`${actor.kind}:${actor.index}`} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
            <span style={headingStyle}>{actorLabel(actor)}</span>
            {startingAttack && <span style={hintStyle}>Starts out attacking NPC {startingAttack.npcIndex}. Walk to cancel it.</span>}
            {actionsOf(actor).map((action) => (
              <ActionRow
                key={`${action.tick}-${action.type}`}
                action={action}
                hasHappened={action.tick <= currentTick}
                blockedReason={removeError(actor, action)}
                isAddingStep={onAddStep !== undefined}
                onSeek={() => {
                  onAddStep?.(action.tick, describeAction(action));
                  onSeekToTick(action.tick);
                }}
                onRemove={() => removeAction(actor, action)}
              />
            ))}
          </div>
        );
      })}
    </>
  );
}
