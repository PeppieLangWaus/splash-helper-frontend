import { useState } from 'react';
import type { RefObject } from 'react';
import type { TileBounds } from '../../simulator/tile';
import { colors } from '../../theme';
import { DEFAULT_FOLLOW_RADIUS, FIT_GUIDE_VIEW, MAX_FOLLOW_RADIUS, MIN_FOLLOW_RADIUS, constrainedBounds } from './guideView';
import type { GuideView } from './guideView';
import { MAX_STEPS, MAX_STEP_TEXT_LENGTH, MAX_STEP_TICK, sortedSteps } from './sceneSteps';
import type { SceneStep } from './sceneSteps';
import { Field, NumberField, SectionTitle } from './settingsFields';
import { fieldInputStyle } from './settingsHelpers';
import { buttonStyle, smallInputStyle } from './uiStyles';


interface Props {
  steps: readonly SceneStep[];
  currentTick: number;
  onStepsChange: (steps: SceneStep[]) => void;
  guideView: GuideView;
  onGuideViewChange: (view: GuideView) => void;
  playerCount: number;
  selectedPlayerIndex: number | null;
  visibleTilesRef: RefObject<(() => TileBounds) | null>;
  isPickingRegion: boolean;
  pickedRegionTarget: ViewTarget;
  onTogglePickRegion: (target: ViewTarget) => void;
}

/** What a view belongs to: the scene's starting view, or the step at this position. */
export type ViewTarget = 'scene' | number;

const INHERIT_VIEW = 'inherit';

interface ViewFieldsProps {
  view: GuideView | undefined;
  onChange: (view: GuideView | undefined) => void;
  target: ViewTarget;
  playerCount: number;
  selectedPlayerIndex: number | null;
  visibleTilesRef: RefObject<(() => TileBounds) | null>;
  isPickingRegion: boolean;
  onTogglePickRegion: (target: ViewTarget) => void;
  detailsOpen: boolean;
  onToggleDetails?: () => void;
}

const VIEW_MODES: ReadonlyArray<{ mode: GuideView['mode']; label: string }> = [
  { mode: 'fit', label: 'Fit the whole scene' },
  { mode: 'follow', label: 'Follow a player' },
  { mode: 'static', label: 'Fixed tiles' },
];

const STATIC_BOUND_FIELDS: ReadonlyArray<{ key: keyof TileBounds; label: string }> = [
  { key: 'minX', label: 'West-most tile x' },
  { key: 'maxX', label: 'East-most tile x' },
  { key: 'minY', label: 'South-most tile y' },
  { key: 'maxY', label: 'North-most tile y' },
];

const COORDINATE_LIMIT = 30_000;

function ViewFields({ view, onChange, target, playerCount, selectedPlayerIndex, visibleTilesRef, isPickingRegion, onTogglePickRegion, detailsOpen, onToggleDetails }: ViewFieldsProps) {
  function chooseMode(mode: GuideView['mode'] | typeof INHERIT_VIEW) {
    if (mode === INHERIT_VIEW) {
      onChange(undefined);
    } else if (mode === 'follow') {
      onChange({ mode, radius: DEFAULT_FOLLOW_RADIUS, playerIndex: Math.min(selectedPlayerIndex ?? 0, Math.max(0, playerCount - 1)) });
    } else if (mode === 'static') {
      const visible = visibleTilesRef.current?.();
      onChange(visible ? { mode, bounds: visible } : { mode, bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 } });
    } else {
      onChange(FIT_GUIDE_VIEW);
    }
  }

  return (
    <>
      <Field label={target === 'scene' ? 'Show' : 'View from here'}>
        <select
          style={{ ...fieldInputStyle, width: 'auto' }}
          aria-label={target === 'scene' ? undefined : `View of step ${target + 1}`}
          value={view?.mode ?? INHERIT_VIEW}
          onChange={(event) => chooseMode(event.target.value as GuideView['mode'] | typeof INHERIT_VIEW)}
        >
          {target !== 'scene' && <option value={INHERIT_VIEW}>Same as before</option>}
          {VIEW_MODES.map(({ mode, label }) => (
            <option key={mode} value={mode}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      {onToggleDetails && (view?.mode === 'follow' || view?.mode === 'static') && (
        <button type="button" style={buttonStyle(false)} aria-expanded={detailsOpen} onClick={onToggleDetails}>
          {detailsOpen ? 'Hide view settings' : 'Edit view settings'}
        </button>
      )}
      {detailsOpen && view?.mode === 'follow' && (
        <>
          {playerCount > 1 && (
            <Field label="Player to follow">
              <select
                style={{ ...fieldInputStyle, width: 'auto' }}
                value={Math.min(view.playerIndex, playerCount - 1)}
                onChange={(event) => onChange({ ...view, playerIndex: Number(event.target.value) })}
              >
                {Array.from({ length: playerCount }, (_, index) => (
                  <option key={index} value={index}>
                    Player {index + 1}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <NumberField
            label="Tiles around the player"
            value={view.radius}
            min={MIN_FOLLOW_RADIUS}
            max={MAX_FOLLOW_RADIUS}
            onChange={(radius) => onChange({ ...view, radius })}
          />
        </>
      )}
      {detailsOpen && view?.mode === 'static' && (
        <>
          {STATIC_BOUND_FIELDS.map(({ key, label }) => (
            <NumberField
              key={key}
              label={label}
              value={view.bounds[key]}
              min={-COORDINATE_LIMIT}
              max={COORDINATE_LIMIT}
              onChange={(value) => onChange({ ...view, bounds: constrainedBounds(view.bounds, key, value) })}
            />
          ))}
          <button type="button" style={buttonStyle(isPickingRegion)} onClick={() => onTogglePickRegion(target)}>
            {isPickingRegion ? 'Drag over the tiles… (Esc cancels)' : 'Drag to select the tiles'}
          </button>
          <button
            type="button"
            style={buttonStyle(false)}
            onClick={() => {
              const visible = visibleTilesRef.current?.();
              if (visible) onChange({ mode: 'static', bounds: visible });
            }}
          >
            Use the tiles in view now
          </button>
        </>
      )}
    </>
  );
}


export default function StepsPanel({
  steps,
  currentTick,
  onStepsChange,
  guideView,
  onGuideViewChange,
  playerCount,
  selectedPlayerIndex,
  visibleTilesRef,
  isPickingRegion,
  pickedRegionTarget,
  onTogglePickRegion,
}: Props) {
  const [expandedViewStep, setExpandedViewStep] = useState<number | null>(null);

  function replaceStep(index: number, patch: Partial<SceneStep>) {
    onStepsChange(steps.map((step, position) => (position === index ? { ...step, ...patch } : step)));
  }

  function replaceStepView(index: number, view: GuideView | undefined) {
    onStepsChange(steps.map((step, position) => (position === index ? { ...step, view } : step)));
    if (view && view.mode !== 'fit') setExpandedViewStep(index);
  }

  function pickingFor(target: ViewTarget): boolean {
    return isPickingRegion && pickedRegionTarget === target;
  }

  return (
    <>
      <SectionTitle
        help={
          <>
            Steps show in the view-only link of this scene as a picker next to the time controls. Each starts at a tick and stays active until the next one starts. A step can also move the camera: it glides to that step's view when the step starts.
            <br />
            Style a description with <code>[1]</code> or <code>[NE]</code> for a tile marker, <code>**bold**</code>, <code>*italic*</code> and <code>__underline__</code>.
          </>
        }
      >
        Steps
      </SectionTitle>
      {steps.map((step, index) => (
        <div key={index} style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
            <input
              type="number"
              min={0}
              max={MAX_STEP_TICK}
              aria-label={`Start tick of step ${index + 1}`}
              title="Start tick"
              style={{ ...smallInputStyle, width: 64 }}
              value={step.tick}
              onChange={(event) => replaceStep(index, { tick: Math.max(0, Math.min(MAX_STEP_TICK, Math.floor(Number(event.target.value) || 0))) })}
              onBlur={() => onStepsChange(sortedSteps(steps))}
            />
            <input
              type="text"
              maxLength={MAX_STEP_TEXT_LENGTH}
              aria-label={`Description of step ${index + 1}`}
              placeholder="What happens"
              style={{ ...smallInputStyle, flex: 1, minWidth: 0, width: 'auto' }}
              value={step.text}
              onChange={(event) => replaceStep(index, { text: event.target.value })}
            />
            <button
              type="button"
              style={buttonStyle(false)}
              aria-label={`Remove step ${index + 1}`}
              onClick={() => {
                setExpandedViewStep(null);
                onStepsChange(steps.filter((_, position) => position !== index));
              }}
            >
              ×
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', paddingLeft: '0.6rem', borderLeft: `2px solid ${colors.borderStrong}` }}>
            <ViewFields
              view={step.view}
              onChange={(view) => replaceStepView(index, view)}
              target={index}
              playerCount={playerCount}
              selectedPlayerIndex={selectedPlayerIndex}
              visibleTilesRef={visibleTilesRef}
              isPickingRegion={pickingFor(index)}
              onTogglePickRegion={onTogglePickRegion}
              detailsOpen={expandedViewStep === index || pickingFor(index)}
              onToggleDetails={() => setExpandedViewStep(expandedViewStep === index ? null : index)}
            />
          </div>
        </div>
      ))}
      {steps.length === 0 && <span style={{ color: colors.textFaint, fontSize: '0.85rem' }}>No steps yet.</span>}
      <button
        type="button"
        style={buttonStyle(false)}
        disabled={steps.length >= MAX_STEPS}
        onClick={() => onStepsChange(sortedSteps([...steps, { tick: currentTick, text: '' }]))}
      >
        Add step at tick {currentTick}
      </button>
      <SectionTitle help="Where the view-only link of this scene looks before the first step that sets a view. Dragging or scrolling there overrides it until the next view change or Reset view. This editor always keeps the whole scene in view.">
        Starting view
      </SectionTitle>
      <ViewFields
        view={guideView}
        onChange={(view) => onGuideViewChange(view ?? FIT_GUIDE_VIEW)}
        target="scene"
        playerCount={playerCount}
        selectedPlayerIndex={selectedPlayerIndex}
        visibleTilesRef={visibleTilesRef}
        isPickingRegion={pickingFor('scene')}
        onTogglePickRegion={onTogglePickRegion}
        detailsOpen
      />
    </>
  );
}
