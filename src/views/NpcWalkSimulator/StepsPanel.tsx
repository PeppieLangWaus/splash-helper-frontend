import type { RefObject } from 'react';
import type { TileBounds } from '../../simulator/tile';
import { colors } from '../../theme';
import { DEFAULT_FOLLOW_RADIUS, FIT_GUIDE_VIEW, MAX_FOLLOW_RADIUS, MIN_FOLLOW_RADIUS, constrainedBounds } from './guideView';
import type { GuideView } from './guideView';
import { MAX_STEPS, MAX_STEP_TEXT_LENGTH, MAX_STEP_TICK, sortedSteps } from './sceneSteps';
import type { SceneStep } from './sceneSteps';
import { Field, Hint, NumberField, SectionTitle } from './settingsFields';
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

export default function StepsPanel({
  steps,
  currentTick,
  onStepsChange,
  guideView,
  onGuideViewChange,
  playerCount,
  selectedPlayerIndex,
  visibleTilesRef,
}: Props) {
  function chooseMode(mode: GuideView['mode']) {
    if (mode === 'follow') {
      onGuideViewChange({ mode, radius: DEFAULT_FOLLOW_RADIUS, playerIndex: Math.min(selectedPlayerIndex ?? 0, Math.max(0, playerCount - 1)) });
    } else if (mode === 'static') {
      const visible = visibleTilesRef.current?.();
      onGuideViewChange(visible ? { mode, bounds: visible } : { mode, bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 } });
    } else {
      onGuideViewChange(FIT_GUIDE_VIEW);
    }
  }

  function replaceStep(index: number, patch: Partial<SceneStep>) {
    onStepsChange(steps.map((step, position) => (position === index ? { ...step, ...patch } : step)));
  }

  return (
    <>
      <SectionTitle>Steps</SectionTitle>
      <Hint>
        Steps show in the view-only link of this scene as a picker next to the time controls. Each starts at a tick and stays active until the next one starts.
      </Hint>
      {steps.map((step, index) => (
        <div key={index} style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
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
            onClick={() => onStepsChange(steps.filter((_, position) => position !== index))}
          >
            ×
          </button>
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
      <SectionTitle>View-only camera</SectionTitle>
      <Hint>
        What the view-only link of this scene shows. Dragging or scrolling there overrides it until Reset view is pressed. This editor always keeps the whole
        scene in view.
      </Hint>
      <Field label="Show">
        <select
          style={{ ...fieldInputStyle, width: 'auto' }}
          value={guideView.mode}
          onChange={(event) => chooseMode(event.target.value as GuideView['mode'])}
        >
          {VIEW_MODES.map(({ mode, label }) => (
            <option key={mode} value={mode}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      {guideView.mode === 'follow' && (
        <>
          {playerCount > 1 && (
            <Field label="Player to follow">
              <select
                style={{ ...fieldInputStyle, width: 'auto' }}
                value={Math.min(guideView.playerIndex, playerCount - 1)}
                onChange={(event) => onGuideViewChange({ ...guideView, playerIndex: Number(event.target.value) })}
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
            value={guideView.radius}
            min={MIN_FOLLOW_RADIUS}
            max={MAX_FOLLOW_RADIUS}
            onChange={(radius) => onGuideViewChange({ ...guideView, radius })}
          />
        </>
      )}
      {guideView.mode === 'static' && (
        <>
          {STATIC_BOUND_FIELDS.map(({ key, label }) => (
            <NumberField
              key={key}
              label={label}
              value={guideView.bounds[key]}
              min={-COORDINATE_LIMIT}
              max={COORDINATE_LIMIT}
              onChange={(value) => onGuideViewChange({ ...guideView, bounds: constrainedBounds(guideView.bounds, key, value) })}
            />
          ))}
          <button
            type="button"
            style={buttonStyle(false)}
            onClick={() => {
              const visible = visibleTilesRef.current?.();
              if (visible) onGuideViewChange({ mode: 'static', bounds: visible });
            }}
          >
            Use the tiles in view now
          </button>
        </>
      )}
    </>
  );
}
