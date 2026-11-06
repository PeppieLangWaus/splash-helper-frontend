import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { runBatch } from '../../simulator/batch';
import type { BatchResult, TickSummary } from '../../simulator/batch';
import { RUN_UNTIL_DESPAWN_CEILING_TICKS, runDespawnTest } from '../../simulator/despawnTest';
import type { DespawnTestProgress, DespawnTestResult } from '../../simulator/despawnTest';
import { DEFAULT_WALK_RULES, SERVER_TICK_MS } from '../../simulator/rules';
import {
  advanceTick,
  createSimulation,
  isNpcDespawned,
  isNpcFrozen,
  isNpcInCombat,
  isExemptFromStuckDespawn,
  isNpcStunned,
  restoreSimulation,
  sendPlayerTo,
  setAttacksPaused,
  setPlayerSpeed,
  snapshotSimulation,
  ticksUntilStuckDespawn,
} from '../../simulator/simulation';
import type { NpcState, SimulationSetup, SimulationSnapshot, SimulationState } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile, TileBounds } from '../../simulator/tile';
import { colors } from '../../theme';
import MaterialIcon from './MaterialIcon';
import SceneToolBar from './SceneToolBar';
import ShortcutsList from './ShortcutsList';
import { hasToolSettings } from './toolSettingsVisibility';
import TimeControls from './TimeControls';
import ToolSettings from './ToolSettings';
import type { DoorSwingChoice } from './ToolSettings';
import { NumberField, ToggleSwitch } from './settingsFields';
import type { Camera, CompassDirection } from './camera';
import Compass from './Compass';
import { loadViewTop, saveViewTop } from './viewOrientation';
import { tileKey } from '../../simulator/grid';
import type { DiagonalSwing, DoorTarget } from '../../simulator/grid';
import {
  applyEditorTool,
  findDoorTargetAt,
  isDoorTargetOpen,
  nextDiagonalSwing,
  nextDoorSwing,
  withDiagonalDoors,
  withDiagonalWalls,
  withDoors,
  withNpcAction,
  withPlayerAction,
  withNpcTarget,
  withPlayerAttack,
  withoutNpc,
  withDoorTargetToggled,
  withWalls,
} from './editorTools';
import { loadDisplaySettings, saveDisplaySettings, withoutOverlaysAt } from './displaySettings';
import type { MapSettings } from './displaySettings';
import { MAX_PLANE } from './mapTiles';
import { ALL_OVERLAYS_VISIBLE } from './drawSimulation';
import type { NpcOverlayVisibility } from './drawSimulation';
import { DEFAULT_VARIANT_BY_GROUP, cycleVariant, groupForDigit, groupOfTool, isBrushSceneTool, paintToolFor, playerToolForKind } from './sceneTools';
import type { SceneToolGroup, SceneToolId } from './sceneTools';
import {
  deleteSelectables,
  includesSelectable,
  mergeSelectables,
  moveSelectable,
  positionsOfSimulation,
  rotateSelectables,
  selectableAt,
  selectableExists,
  selectableKey,
  selectablesInRect,
  toggleSelectable,
} from './selection';
import type { Selectable, TileRect } from './selection';
import { describeEvent } from './eventLog';
import { tileLabelEntryAt, withNpcLabel, withTileLabel, withoutTileLabel } from './labels';
import { contextMenuActions } from './contextMenu';
import SimulatorContextMenu from './SimulatorContextMenu';
import type { EditableLabel, PlainContextMenuAction } from './SimulatorContextMenu';
import { PanelCard, PanelToggle } from './FloatingPanel';
import type { PointerTarget } from './pointerTarget';
import SimulatorCanvas from './SimulatorCanvas';
import type { PointerModifiers } from './SimulatorCanvas';
import SequencePanel from './SequencePanel';
import type { PickMode } from './SequencePanel';
import SimulatorControls from './SimulatorControls';
import { clearSavedScene, loadSavedScene, saveScene } from './sceneStorage';
import { getGuideSimulatorScene, getSimulatorScene } from '../../api';
import type { SimulatorSceneDetail, SimulatorSceneSummary } from '../../api';
import ScenesPanel from './ScenesPanel';
import StepPicker from './StepPicker';
import StepsPanel from './StepsPanel';
import { FIT_GUIDE_VIEW, guideViewBounds } from './guideView';
import type { GuideView } from './guideView';
import { focusTileBounds } from './focusRegion';
import { activeStepIndex } from './sceneSteps';
import type { SceneStep } from './sceneSteps';
import { useAuth } from '../../context/AuthContext';
import { decodeSharedState, encodeSharedState, readGuideNameFromLocation, readSceneIdFromLocation, readSharedStateFromLocation, removeShareFromLocation } from './shareLink';
import { buttonStyle, smallInputStyle } from './uiStyles';
import { useLockedPageScroll, useNavBottom } from './useFullscreenLayout';
import { EMPTY_BRUSH_LINE } from './wallLine';
import type { BrushLine } from './wallLine';

const MAX_LOGGED_EVENTS = 150;
const MAX_REWIND_TICKS = 1000;
const MAX_BATCH_TICKS = 5_000_000;

const INITIAL_SETUP: SimulationSetup = {
  blockedTiles: [],
  walls: [],
  npcs: [{ spawn: { x: 0, y: 0 } }],
  players: [],
  rules: DEFAULT_WALK_RULES,
};

type PanelId = 'rules' | 'sequence' | 'steps' | 'view' | 'live' | 'heatmap' | 'despawn' | 'log' | 'share' | 'shortcuts';

type DragState = { kind: 'marquee'; from: Tile; additive: boolean } | { kind: 'move'; item: Selectable; hasMoved: boolean };

interface ContextMenuState {
  point: { x: number; y: number };
  target: PointerTarget;
}

const MAX_UNDO_STEPS = 100;

const READ_ONLY_KEY_CODES = ['Space', 'ArrowRight', 'ArrowLeft'];

function paintsOnDrag(tool: SceneToolId): boolean {
  return ['obstacle', 'pillar', 'player', 'splasher', 'blocker'].includes(tool);
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'SELECT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return true;
  return target instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button'].includes(target.type);
}

const PANELS: ReadonlyArray<{ id: PanelId; glyph: ReactNode; title: string }> = [
  { id: 'rules', glyph: '⚙', title: 'Rules' },
  { id: 'sequence', glyph: '⏱', title: 'Action sequence' },
  { id: 'steps', glyph: '☷', title: 'Guide steps and view' },
  { id: 'view', glyph: '◐', title: 'Display' },
  { id: 'live', glyph: '◎', title: 'Live state' },
  { id: 'heatmap', glyph: '▦', title: 'Heatmap run' },
  { id: 'despawn', glyph: '⧖', title: 'Despawn test' },
  { id: 'log', glyph: '☰', title: 'Event log' },
  { id: 'share', glyph: '↗', title: 'Share' },
  { id: 'shortcuts', glyph: <MaterialIcon name="keyboard" size={24} />, title: 'Keyboard shortcuts' },
];

interface LoggedEvent {
  key: number;
  text: string;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', fontSize: '0.85rem' }}>
      <span style={{ color: colors.textFaint }}>{label}</span>
      <span style={{ color: colors.text, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <ToggleSwitch label={label} checked={checked} onChange={onChange} />;
}

function Hint({ children }: { children: ReactNode }) {
  return <span style={{ color: colors.textFaint, fontSize: '0.78rem', lineHeight: 1.5 }}>{children}</span>;
}

interface HeatmapStatsProps {
  heatmap: BatchResult;
  targetTile: Tile | null;
  showHeatmap: boolean;
  onShowHeatmapChange: (show: boolean) => void;
}

function HeatmapStats({ heatmap, targetTile, showHeatmap, onShowHeatmapChange }: HeatmapStatsProps) {
  const { target, mostVisited } = heatmap;
  const ticksEach = Math.round(heatmap.ticksSimulated / Math.max(1, heatmap.runs));
  const targetIsStale = target && (!targetTile || !sameTile(target.tile, targetTile));
  return (
    <>
      <Checkbox label="Show heatmap" checked={showHeatmap} onChange={onShowHeatmapChange} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ height: 8, borderRadius: 4, background: 'linear-gradient(to right, rgba(251,146,60,0.15), rgba(251,146,60,0.9))' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: colors.textFaint }}>
          <span>rarely visited</span>
          <span>{mostVisited ? `most visited: ${formatPercent(mostVisited.visits, heatmap.totalVisits)} of time` : ''}</span>
        </div>
      </div>
      <StatRow label="Runs × ticks" value={`${heatmap.runs.toLocaleString()} × ${ticksEach.toLocaleString()}`} />
      <StatRow label="Different tiles used" value={heatmap.distinctTiles.toLocaleString()} />
      <StatRow
        label="Most visited tile"
        value={mostVisited ? `(${mostVisited.tile.x}, ${mostVisited.tile.y}) · ${formatPercent(mostVisited.visits, heatmap.totalVisits)}` : '–'}
      />
      <StatRow label="Farthest from spawn" value={`${heatmap.maxDistanceFromSpawn} tiles`} />
      <StatRow label="Ticks spent blocked" value={formatPercent(heatmap.blockedTicks, heatmap.ticksSimulated)} />
      <StatRow label="Time in combat" value={formatPercent(heatmap.combatTicks, heatmap.totalVisits)} />
      <StatRow label="Runs with a despawn" value={`${heatmap.runsWithDespawn.toLocaleString()} (${formatPercent(heatmap.runsWithDespawn, heatmap.runs)})`} />
      <StatRow label="Despawns in total" value={heatmap.despawns.toLocaleString()} />
      <StatRow label="Time to first despawn" value={describeTickSummary(heatmap.firstDespawn)} />
      {target && (
        <>
          <StatRow label={`Target (${target.tile.x}, ${target.tile.y}) reached`} value={`${formatPercent(target.runsReached, heatmap.runs)} of runs`} />
          <StatRow label="Time to first reach" value={describeTickSummary(target.firstArrival)} />
          {target.firstArrival && <StatRow label="90% of runs reached it within" value={formatDuration(target.firstArrival.p90)} />}
          {targetIsStale && <Hint>The target tile has changed since this run; run again to update these numbers.</Hint>}
        </>
      )}
    </>
  );
}

function DespawnStats({ result }: { result: DespawnTestResult }) {
  const { summary, histogram } = result;
  const tallestBin = Math.max(1, ...histogram.map((bin) => bin.count));
  return (
    <>
      <StatRow label="Base seed" value={result.seed.toString()} />
      {result.cancelled && <Hint>Cancelled after {result.runs.toLocaleString()} of {result.requestedRuns.toLocaleString()} runs; these numbers only cover the finished runs.</Hint>}
      <StatRow label="Despawned" value={`${result.despawnedRuns.toLocaleString()} of ${result.runs.toLocaleString()} runs (${formatPercent(result.despawnedRuns, result.runs)})`} />
      {result.survivedRuns > 0 && (
        <StatRow label={`Still alive after ${formatDuration(result.maxTicks)}`} value={`${result.survivedRuns.toLocaleString()} (${formatPercent(result.survivedRuns, result.runs)})`} />
      )}
      {summary && result.fastest !== null && result.slowest !== null && (
        <>
          <StatRow label="Median" value={`${formatDuration(summary.median)} · ${summary.median} ticks`} />
          <StatRow label="Mean" value={`${formatDuration(summary.mean)} · ${Math.round(summary.mean)} ticks`} />
          <StatRow label="90% despawned within" value={`${formatDuration(summary.p90)} · ${summary.p90} ticks`} />
          <StatRow label="Fastest" value={`${formatDuration(result.fastest)} · ${result.fastest} ticks`} />
          <StatRow label="Slowest" value={`${formatDuration(result.slowest)} · ${result.slowest} ticks`} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {histogram.map((bin) => (
              <div key={bin.fromTick} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: colors.textFaint }}>
                <span style={{ width: 84, textAlign: 'right' }}>
                  {bin.fromTick === bin.toTick ? bin.fromTick : `${bin.fromTick}–${bin.toTick}`}
                </span>
                <div style={{ flex: 1, height: 10, background: 'rgba(251,146,60,0.08)', borderRadius: 2 }}>
                  <div style={{ width: `${(bin.count / tallestBin) * 100}%`, height: '100%', background: 'rgba(251,146,60,0.9)', borderRadius: 2 }} />
                </div>
                <span style={{ width: 36 }}>{bin.count}</span>
              </div>
            ))}
            <span style={{ fontSize: '0.72rem', color: colors.textFaint }}>Despawn tick, number of runs</span>
          </div>
        </>
      )}
      {result.despawnedRuns === 0 && result.runs > 0 && (
        <Hint>
          Nothing despawned. A despawn needs the NPC to go the stuck limit (see Rules) without moving, so it must be boxed in or
          waiting on a blocked path; a stationary NPC with no walk in progress is exempt.
        </Hint>
      )}
    </>
  );
}

function sameHoverTarget(a: PointerTarget | null, b: PointerTarget | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    sameTile(a.tile, b.tile) &&
    a.isNearEdge === b.isNearEdge &&
    a.nearestEdge.side === b.nearestEdge.side &&
    sameTile(a.nearestEdge, b.nearestEdge)
  );
}

function describeHoveredTile(tile: Tile, heatmap: BatchResult | null): string {
  const coordinates = `Tile (${tile.x}, ${tile.y})`;
  if (!heatmap) return coordinates;
  const visits = heatmap.visits.get(tileKey(tile)) ?? 0;
  return `${coordinates}: ${visits.toLocaleString()} visits, ${formatPercent(visits, heatmap.totalVisits)} of time`;
}

function describeCombat(simulation: SimulationState, npc: NpcState): string {
  if (isNpcDespawned(npc)) return 'Despawned';
  if (isNpcStunned(simulation, npc)) return `Stunned for ${npc.stunnedUntilTick - simulation.tick} more ticks`;
  if (isNpcFrozen(simulation, npc)) return `Frozen for ${npc.frozenUntilTick - simulation.tick} more ticks`;
  if (isNpcInCombat(simulation, npc)) return npc.combatMode === 'none' ? 'In combat' : `In combat, ${npc.combatMode}`;
  return npc.recoveringFromCombat ? 'Standing still after combat' : 'Not in combat';
}

function formatTile(tile: Tile): string {
  return `(${tile.x}, ${tile.y})`;
}

function formatPercent(part: number, whole: number): string {
  return whole === 0 ? '–' : `${((part / whole) * 100).toFixed(1)}%`;
}

function formatDuration(ticks: number): string {
  const seconds = (ticks * SERVER_TICK_MS) / 1000;
  return seconds < 120 ? `${seconds.toFixed(1)} s` : `${(seconds / 60).toFixed(1)} min`;
}

function describeTickSummary(summary: TickSummary | null): string {
  return summary ? `median ${formatDuration(summary.median)}, mean ${formatDuration(summary.mean)}` : '–';
}

interface Props {
  readOnly?: boolean;
}

export default function NpcWalkSimulatorView({ readOnly = false }: Props) {
  useLockedPageScroll();
  const navBottom = useNavBottom();

  const [sharedState] = useState(() => readSharedStateFromLocation() ?? (readOnly ? null : loadSavedScene()));
  const [setup, setSetup] = useState<SimulationSetup>(sharedState?.setup ?? INITIAL_SETUP);
  const [seed, setSeed] = useState(() => sharedState?.seed ?? randomSeed());
  const [simulation, setSimulation] = useState(() => createSimulation(setup, seed));
  const [frame, setFrame] = useState(0);
  const rewindHistory = useRef<SimulationSnapshot[]>([]);
  const [rewindDepth, setRewindDepth] = useState(0);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [viewTop, setViewTop] = useState<CompassDirection>(loadViewTop);
  const changeViewTop = useCallback((top: CompassDirection) => {
    setViewTop(top);
    saveViewTop(top);
    setCamera(null);
  }, []);
  const [events, setEvents] = useState<LoggedEvent[]>([]);
  const [tool, setTool] = useState<SceneToolId>('full-wall');
  const [variantByGroup, setVariantByGroup] = useState(DEFAULT_VARIANT_BY_GROUP);
  const chooseTool = useCallback((next: SceneToolId) => {
    setTool(next);
    setVariantByGroup((previous) => ({ ...previous, [groupOfTool(next).id]: next }));
  }, []);
  const [selection, setSelection] = useState<Selectable[]>([]);
  const [marquee, setMarquee] = useState<TileRect | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const undoStack = useRef<SimulationSetup[]>([]);
  const redoStack = useRef<SimulationSetup[]>([]);
  const [pathTick, setPathTick] = useState(1);
  const [walkNow, setWalkNow] = useState(false);
  const [initialDisplay] = useState(loadDisplaySettings);
  const [npcOverlays, setNpcOverlays] = useState<NpcOverlayVisibility[]>(initialDisplay.npcOverlays);
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [heatmap, setHeatmap] = useState<BatchResult | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showBlockFlags, setShowBlockFlags] = useState(initialDisplay.showBlockFlags);
  const [mapSettings, setMapSettings] = useState<MapSettings>(initialDisplay.map);
  useEffect(() => {
    saveDisplaySettings({ showBlockFlags, npcOverlays, map: mapSettings });
  }, [showBlockFlags, npcOverlays, mapSettings]);
  const [batchRuns, setBatchRuns] = useState(200);
  const [batchTicks, setBatchTicks] = useState(1000);
  const [despawnResult, setDespawnResult] = useState<DespawnTestResult | null>(null);
  const [despawnRuns, setDespawnRuns] = useState(200);
  const [despawnMaxTicks, setDespawnMaxTicks] = useState(3000);
  const [despawnFreshSeeds, setDespawnFreshSeeds] = useState(true);
  const [despawnUntilDespawn, setDespawnUntilDespawn] = useState(false);
  const [despawnProgress, setDespawnProgress] = useState<DespawnTestProgress | null>(null);
  const despawnAbort = useRef<AbortController | null>(null);
  const [brushPreview, setBrushPreview] = useState<BrushLine>(EMPTY_BRUSH_LINE);
  const [steps, setSteps] = useState<SceneStep[]>(sharedState?.steps ?? []);
  const [guideView, setGuideView] = useState<GuideView>(sharedState?.guideView ?? FIT_GUIDE_VIEW);
  const visibleTilesRef = useRef<(() => TileBounds) | null>(null);
  const [selectedNpcIndex, setSelectedNpcIndex] = useState(0);
  const [targetTile, setTargetTile] = useState<Tile | null>(sharedState?.targetTile ?? null);
  const [doorSwing, setDoorSwing] = useState<DoorSwingChoice>({ hingeAtEnd: false, swingsHigh: false });
  const [diagonalSwing, setDiagonalSwing] = useState<DiagonalSwing>('down');
  const [hoverTarget, setHoverTarget] = useState<PointerTarget | null>(null);
  const [walkTarget, setWalkTarget] = useState<Tile | null>(null);
  const [doorTarget, setDoorTarget] = useState<DoorTarget | null>(null);
  const [picking, setPicking] = useState<PickMode | null>(null);
  const [isPickingTarget, setIsPickingTarget] = useState(false);
  const [openPanels, setOpenPanels] = useState<ReadonlySet<PanelId>>(new Set());
  const [labelText, setLabelText] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const rules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const activeNpcIndex = Math.min(selectedNpcIndex, setup.npcs.length - 1);
  const npc = simulation.npcs[activeNpcIndex];
  const selectedPlayer = selectedPlayerId === null ? undefined : simulation.players.find((player) => player.id === selectedPlayerId);

  function discardRunningDespawnTest() {
    despawnAbort.current?.abort();
    despawnAbort.current = null;
    setDespawnProgress(null);
  }

  function recordUndoStep() {
    undoStack.current.push(setup);
    if (undoStack.current.length > MAX_UNDO_STEPS) undoStack.current.shift();
    redoStack.current = [];
  }

  function rebuild(nextSetup: SimulationSetup, nextSeed: number, nextSelection?: Selectable[], isUndoable = true) {
    if (isUndoable && nextSetup !== setup) recordUndoStep();
    discardRunningDespawnTest();
    setSetup(nextSetup);
    setSeed(nextSeed);
    setSimulation(createSimulation(nextSetup, nextSeed));
    rewindHistory.current = [];
    setRewindDepth(0);
    setEvents([]);
    setHeatmap(null);
    setDespawnResult(null);
    setSelectedPlayerId((previous) => (previous !== null && previous < nextSetup.players.length ? previous : null));
    setSelection((previous) => nextSelection ?? previous.filter((item) => selectableExists(nextSetup, item)));
    setFrame((previous) => previous + 1);
  }

  useEffect(() => () => despawnAbort.current?.abort(), []);

  const encodedShare = useMemo(() => encodeSharedState({ setup, seed, targetTile, steps, guideView }), [setup, seed, targetTile, steps, guideView]);
  const [currentScene, setCurrentScene] = useState<SimulatorSceneSummary | null>(null);
  const [sceneLoadFailed, setSceneLoadFailed] = useState(false);

  useEffect(() => {
    if (!readOnly) saveScene(encodedShare);
  }, [encodedShare, readOnly]);

  const { token } = useAuth();
  const initialToken = useRef(token);

  useEffect(() => {
    const sceneId = readSceneIdFromLocation();
    const guideName = readGuideNameFromLocation();
    if (!readOnly) removeShareFromLocation();
    if (!sceneId && !guideName) return;
    let cancelled = false;
    const loading = guideName ? getGuideSimulatorScene(guideName) : getSimulatorScene(sceneId!, initialToken.current);
    loading
      .then((detail) => {
        if (!cancelled) openStoredScene(detail);
      })
      .catch(() => {
        if (!cancelled) setSceneLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on mount, reading the link that opened the page
  }, []);

  const stepSimulation = useCallback(() => {
    rewindHistory.current.push(snapshotSimulation(simulation));
    if (rewindHistory.current.length > MAX_REWIND_TICKS) rewindHistory.current.shift();
    setRewindDepth(rewindHistory.current.length);
    const tickEvents = advanceTick(simulation);
    const logged = tickEvents
      .filter((event) => event.type !== 'npc-moved')
      .map((event, index) => ({ key: simulation.tick * 100 + index, text: `[${simulation.tick}] ${describeEvent(event)}` }));
    if (logged.length > 0) {
      setEvents((previous) => [...logged.reverse(), ...previous].slice(0, MAX_LOGGED_EVENTS));
    }
    setFrame((previous) => previous + 1);
  }, [simulation]);

  function stepBack() {
    const snapshot = rewindHistory.current.pop();
    if (!snapshot) return;
    const restored = restoreSimulation(snapshot);
    setIsPlaying(false);
    setSimulation(restored);
    setRewindDepth(rewindHistory.current.length);
    setEvents((previous) => previous.filter((event) => Math.floor(event.key / 100) <= restored.tick));
    setFrame((previous) => previous + 1);
  }

  useEffect(() => {
    if (!isPlaying) return;
    const intervalId = setInterval(stepSimulation, SERVER_TICK_MS / speed);
    return () => clearInterval(intervalId);
  }, [isPlaying, speed, stepSimulation]);

  function togglePanel(id: PanelId) {
    setOpenPanels((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const positions = positionsOfSimulation(simulation);
  const wallIsLow = tool === 'low-wall';

  function selectItems(items: Selectable[]) {
    setSelection(items);
    const lastNpc = [...items].reverse().find((item) => item.kind === 'npc' || item.kind === 'spawn');
    if (lastNpc && 'index' in lastNpc) setSelectedNpcIndex(lastNpc.index);
    const lastPlayer = [...items].reverse().find((item) => item.kind === 'player');
    if (lastPlayer && 'index' in lastPlayer) setSelectedPlayerId(lastPlayer.index);
  }

  function startSelectClick(target: PointerTarget, additive: boolean) {
    const hit = selectableAt(setup, positions, target);
    if (hit && additive) {
      selectItems(toggleSelectable(selection, hit));
    } else if (hit) {
      selectItems(includesSelectable(selection, hit) && selection.length > 1 ? selection : [hit]);
    } else {
      if (!additive) setSelection([]);
      dragRef.current = { kind: 'marquee', from: target.tile, additive };
      setMarquee({ from: target.tile, to: target.tile });
    }
  }

  function startMove(item: Selectable) {
    dragRef.current = { kind: 'move', item, hasMoved: false };
    selectItems([item]);
  }

  function continueDrag(target: PointerTarget): boolean {
    const drag = dragRef.current;
    if (!drag) return false;
    if (drag.kind === 'marquee') {
      setMarquee({ from: drag.from, to: target.tile });
      return true;
    }
    const moved = moveSelectable(setup, drag.item, target);
    if (moved.setup === setup) return true;
    dragRef.current = { kind: 'move', item: moved.item, hasMoved: true };
    const key = selectableKey(drag.item);
    rebuild(moved.setup, seed, selection.map((item) => (selectableKey(item) === key ? moved.item : item)), !drag.hasMoved);
    return true;
  }

  function finishDrag() {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.kind !== 'marquee' || !marquee) {
      setMarquee(null);
      return;
    }
    const found = selectablesInRect(setup, positions, marquee);
    selectItems(drag.additive ? mergeSelectables(selection, found) : found);
    setMarquee(null);
  }

  function addWalk(actor: { kind: 'npc'; index: number } | { kind: 'player'; index: number }, tile: Tile) {
    const walk = { tick: pathTick, type: 'walk' as const, to: tile };
    const nextSetup = actor.kind === 'npc' ? withNpcAction(setup, actor.index, walk) : withPlayerAction(setup, actor.index, walk);
    if (nextSetup === setup) return;
    setPathTick(pathTick + 1);
    rebuild(nextSetup, seed);
  }

  function walkSelectionTo(tile: Tile) {
    const walkers = selection.filter((item) => item.kind === 'npc' || item.kind === 'player');
    const walk = { tick: pathTick, type: 'walk' as const, to: tile };
    let nextSetup = setup;
    let scheduledAny = false;
    for (const walker of walkers) {
      if (walker.kind === 'player' && walkNow) {
        sendPlayerTo(simulation, walker.index, tile);
        setFrame((previous) => previous + 1);
        continue;
      }
      const scheduled = walker.kind === 'npc' ? withNpcAction(nextSetup, walker.index, walk) : withPlayerAction(nextSetup, walker.index, walk);
      scheduledAny ||= scheduled !== nextSetup;
      nextSetup = scheduled;
    }
    if (!scheduledAny) return;
    setPathTick(pathTick + 1);
    rebuild(nextSetup, seed);
  }

  function playerIndexAt(tile: Tile): number | null {
    const index = positions.playerTiles.findIndex((candidate) => sameTile(candidate, tile));
    return index === -1 ? null : index;
  }

  function npcIndexAt(tile: Tile): number | null {
    const index = positions.npcTiles.findIndex((candidate) => sameTile(candidate, tile));
    return index === -1 ? null : index;
  }

  function pickPlayer(index: number, switchTool: boolean) {
    setSelectedPlayerId(index);
    setSelection([{ kind: 'player', index }]);
    const player = setup.players[index];
    if (switchTool && player) chooseTool(playerToolForKind(player.kind ?? 'regular', Boolean(player.attack)));
  }

  function handlePointerTarget(target: PointerTarget, isDragContinuation: boolean, modifiers: PointerModifiers) {
    const { tile } = target;
    if (isPickingTarget) {
      if (!isDragContinuation) {
        setTargetTile(tile);
        setIsPickingTarget(false);
      }
      return;
    }
    if (picking === 'walk') {
      if (!isDragContinuation) {
        setWalkTarget(tile);
        setPicking(null);
      }
      return;
    }
    if (picking === 'door') {
      const clicked = isDragContinuation ? null : findDoorTargetAt(setup, target);
      if (clicked) {
        setDoorTarget(clicked);
        setPicking(null);
      }
      return;
    }
    if (isDragContinuation && continueDrag(target)) return;
    if (isDragContinuation && (modifiers.ctrl || !paintsOnDrag(tool))) return;

    if (modifiers.ctrl && modifiers.shift) {
      removeUnderPointer(target);
      return;
    }

    if (tool === 'select' || modifiers.ctrl) {
      startSelectClick(target, modifiers.ctrl);
      return;
    }
    if (tool === 'move') {
      const hit = selectableAt(setup, positions, target);
      if (hit) startMove(hit);
      return;
    }

    switch (tool) {
      case 'npc': {
        const existing = npcIndexAt(tile);
        if (existing !== null) {
          setSelectedNpcIndex(existing);
          startMove({ kind: 'npc', index: existing });
          return;
        }
        break;
      }
      case 'npc-spawn': {
        const spawnIndex = setup.npcs.findIndex((candidate) => sameTile(candidate.spawn, tile));
        const existing = spawnIndex !== -1 ? spawnIndex : npcIndexAt(tile);
        if (existing !== null) {
          setSelectedNpcIndex(existing);
          if (spawnIndex !== -1) startMove({ kind: 'spawn', index: spawnIndex });
          return;
        }
        break;
      }
      case 'npc-target': {
        const npcHere = npcIndexAt(tile);
        const playerHere = playerIndexAt(tile);
        if (npcHere !== null) {
          setSelectedNpcIndex(npcHere);
        } else if (playerHere !== null) {
          const alreadyChasing = setup.npcs[activeNpcIndex]?.targetPlayerId === playerHere;
          rebuild(withNpcTarget(setup, activeNpcIndex, alreadyChasing ? null : playerHere), seed);
        }
        return;
      }
      case 'npc-path': {
        const existing = npcIndexAt(tile);
        if (existing !== null) setSelectedNpcIndex(existing);
        else addWalk({ kind: 'npc', index: activeNpcIndex }, tile);
        return;
      }
      case 'player':
      case 'splasher':
      case 'blocker': {
        const existing = playerIndexAt(tile);
        if (existing !== null && !modifiers.shift) {
          if (!isDragContinuation) pickPlayer(existing, true);
          return;
        }
        break;
      }
      case 'label': {
        if (isDragContinuation) return;
        const npcHere = modifiers.shift ? null : npcIndexAt(tile);
        const labelled = npcHere === null ? withTileLabel(setup, tile, labelText) : withNpcLabel(setup, npcHere, labelText);
        if (labelled !== setup) rebuild(labelled, seed);
        return;
      }
      case 'player-target': {
        const playerHere = playerIndexAt(tile);
        const npcHere = npcIndexAt(tile);
        if (playerHere !== null) pickPlayer(playerHere, false);
        else if (npcHere !== null && selectedPlayerId !== null) rebuild(withPlayerAttack(setup, selectedPlayerId, npcHere), seed);
        return;
      }
      case 'player-path': {
        const playerHere = playerIndexAt(tile);
        if (playerHere !== null) {
          pickPlayer(playerHere, false);
        } else if (selectedPlayerId !== null && walkNow) {
          sendPlayerTo(simulation, selectedPlayerId, tile);
          setFrame((previous) => previous + 1);
        } else if (selectedPlayerId !== null) {
          addWalk({ kind: 'player', index: selectedPlayerId }, tile);
        }
        return;
      }
    }

    const paintTool = paintToolFor(tool);
    if (!paintTool) return;
    const nextSetup = applyEditorTool(setup, paintTool, target, { low: wallIsLow, selectedNpc: activeNpcIndex, doorSwing, diagonalSwing });
    if (nextSetup === setup) return;
    if (paintTool === 'npc-add') setSelectedNpcIndex(nextSetup.npcs.length - 1);
    const addedPlayer = nextSetup.players.length > setup.players.length;
    rebuild(nextSetup, seed);
    if (addedPlayer) setSelectedPlayerId(nextSetup.players.length - 1);
  }

  function commitBrush(line: BrushLine) {
    const nextSetup =
      tool === 'door'
        ? withDiagonalDoors(
            withDoors(setup, line.edges, doorSwing),
            line.diagonals.map((diagonal) => ({ ...diagonal, open: false, swing: diagonalSwing })),
          )
        : withDiagonalWalls(withWalls(setup, line.edges, wallIsLow), line.diagonals, wallIsLow);
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function removeSelectedNpc() {
    const nextSetup = withoutNpc(setup, activeNpcIndex);
    if (nextSetup === setup) return;
    setNpcOverlays((previous) => withoutOverlaysAt(previous, [activeNpcIndex]));
    rebuild(nextSetup, seed);
  }

  function removeItems(items: Selectable[]) {
    const nextSetup = deleteSelectables(setup, items);
    const removedSomething =
      nextSetup.npcs.length !== setup.npcs.length ||
      nextSetup.players.length !== setup.players.length ||
      items.some((item) => item.kind !== 'npc' && item.kind !== 'spawn' && item.kind !== 'player' && !selectableExists(nextSetup, item));
    if (!removedSomething) return;
    if (nextSetup.npcs.length !== setup.npcs.length) {
      const removedNpcIndices = items.flatMap((item) => (item.kind === 'npc' ? [item.index] : []));
      setNpcOverlays((previous) => withoutOverlaysAt(previous, removedNpcIndices));
    }
    if (nextSetup.players.length !== setup.players.length) setSelectedPlayerId(null);
    const shiftsIndices = items.some((item) => item.kind === 'npc' || item.kind === 'player');
    rebuild(nextSetup, seed, shiftsIndices ? [] : undefined);
  }

  function deleteSelection() {
    if (selection.length === 0) return;
    removeItems(selection);
    setSelection([]);
  }

  function removeUnderPointer(target: PointerTarget) {
    const hit = selectableAt(setup, positions, target);
    if (hit) {
      removeItems([hit]);
      return;
    }
    const nextSetup = withoutTileLabel(setup, target.tile);
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function openContextMenu(target: PointerTarget, point: { x: number; y: number }) {
    const hit = selectableAt(setup, positions, target);
    const isCreature = hit?.kind === 'npc' || hit?.kind === 'player';
    if (hit && isCreature && !includesSelectable(selection, hit)) selectItems([hit]);
    setContextMenu({ point, target });
  }

  const contextMenuView = (() => {
    if (!contextMenu) return null;
    const { target } = contextMenu;
    const hit = selectableAt(setup, positions, target);
    const removable = hit ? (includesSelectable(selection, hit) ? selection : [hit]) : selection;
    const npcHere = npcIndexAt(target.tile);
    const label: EditableLabel | null =
      npcHere !== null
        ? setup.npcs[npcHere].label
          ? { text: setup.npcs[npcHere].label ?? '', color: setup.npcs[npcHere].labelColor ?? null }
          : null
        : (() => {
            const entry = tileLabelEntryAt(setup, target.tile);
            return entry ? { text: entry.text, color: entry.color ?? null } : null;
          })();
    const doorTarget = findDoorTargetAt(setup, target);
    const actions = contextMenuActions({
      hasLabel: label !== null,
      canWalk: selection.some((item) => item.kind === 'npc' || item.kind === 'player'),
      hasRemovable: removable.length > 0,
      doorIsOpen: doorTarget ? isDoorTargetOpen(setup, doorTarget) : null,
    });
    return { actions, label, removable, npcHere, doorTarget };
  })();

  function runContextMenuAction(action: PlainContextMenuAction) {
    if (!contextMenu || !contextMenuView) return;
    const { target } = contextMenu;
    const { removable, npcHere, doorTarget } = contextMenuView;
    setContextMenu(null);
    switch (action) {
      case 'walk-here':
        walkSelectionTo(target.tile);
        break;
      case 'remove':
        removeItems(removable);
        setSelection((previous) => previous.filter((item) => !includesSelectable(removable, item)));
        break;
      case 'remove-label':
        rebuild(npcHere !== null ? withNpcLabel(setup, npcHere, '') : withoutTileLabel(setup, target.tile), seed);
        break;
      case 'open-door':
      case 'close-door':
        if (doorTarget) rebuild(withDoorTargetToggled(setup, doorTarget), seed);
        break;
    }
  }

  function applyContextMenuLabel(text: string, color: string | null) {
    if (!contextMenu || !contextMenuView) return;
    const { npcHere } = contextMenuView;
    setContextMenu(null);
    const labelled = npcHere !== null ? withNpcLabel(setup, npcHere, text, color) : withTileLabel(setup, contextMenu.target.tile, text, color);
    if (labelled !== setup) rebuild(labelled, seed);
  }

  function rotate() {
    if (tool === 'door') {
      setDoorSwing(nextDoorSwing(doorSwing));
      setDiagonalSwing(nextDiagonalSwing(diagonalSwing));
      return;
    }
    const nextSetup = rotateSelectables(setup, selection);
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function changeOverlays(patch: Partial<NpcOverlayVisibility>) {
    setNpcOverlays((previous) => {
      const next = [...previous];
      while (next.length < setup.npcs.length) next.push(ALL_OVERLAYS_VISIBLE);
      next[activeNpcIndex] = { ...(next[activeNpcIndex] ?? ALL_OVERLAYS_VISIBLE), ...patch };
      return next;
    });
  }

  function stepHistory(from: typeof undoStack, to: typeof undoStack) {
    const target = from.current.pop();
    if (!target) return;
    to.current.push(setup);
    rebuild(target, seed, undefined, false);
  }

  function undo() {
    stepHistory(undoStack, redoStack);
  }

  function redo() {
    stepHistory(redoStack, undoStack);
  }

  function togglePlayerSpeed() {
    if (!selectedPlayer) return;
    recordUndoStep();
    const nextSpeed = selectedPlayer.speed === 2 ? 1 : 2;
    setPlayerSpeed(simulation, selectedPlayer.id, nextSpeed);
    setSetup({
      ...setup,
      players: setup.players.map((player, index) => (index === selectedPlayer.id ? { ...player, speed: nextSpeed } : player)),
    });
    setFrame((previous) => previous + 1);
  }

  function seekToTick(tick: number) {
    setIsPlaying(false);
    const fresh = createSimulation(setup, seed);
    rewindHistory.current = [];
    while (fresh.tick < tick) {
      if (fresh.tick >= tick - MAX_REWIND_TICKS) rewindHistory.current.push(snapshotSimulation(fresh));
      advanceTick(fresh);
    }
    setSimulation(fresh);
    setRewindDepth(rewindHistory.current.length);
    setEvents([]);
    setFrame((previous) => previous + 1);
  }

  function resetRun() {
    setIsPlaying(false);
    rebuild(setup, seed);
  }

  function stepOnce() {
    setIsPlaying(false);
    stepSimulation();
  }

  function selectGroup(group: SceneToolGroup) {
    chooseTool(variantByGroup[group.id]);
  }

  const keyActions = useRef({ undo, redo, togglePanel, chooseTool, selectGroup, deleteSelection, rotate, resetRun, stepOnce, stepBack, tool });
  useEffect(() => {
    keyActions.current = { undo, redo, togglePanel, chooseTool, selectGroup, deleteSelection, rotate, resetRun, stepOnce, stepBack, tool };
  });

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isTextEntry(event.target)) return;
      if (readOnly && !READ_ONLY_KEY_CODES.includes(event.code)) return;
      const actions = keyActions.current;
      const hasModifier = event.ctrlKey || event.metaKey;
      const digitGroup = event.code.startsWith('Digit') ? groupForDigit(event.code.slice('Digit'.length)) : undefined;
      if (hasModifier && !event.shiftKey && !event.altKey && digitGroup) {
        event.preventDefault();
        actions.selectGroup(digitGroup);
        return;
      }
      if (hasModifier && !event.altKey && (event.code === 'KeyZ' || event.code === 'KeyY')) {
        event.preventDefault();
        if (event.code === 'KeyY' || event.shiftKey) actions.redo();
        else actions.undo();
        return;
      }
      if (hasModifier && event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) actions.resetRun();
        return;
      }
      if (hasModifier || event.altKey) return;
      switch (event.code) {
        case 'Tab':
          event.preventDefault();
          actions.chooseTool(cycleVariant(actions.tool, event.shiftKey ? -1 : 1));
          break;
        case 'KeyR':
          actions.rotate();
          break;
        case 'Space':
          event.preventDefault();
          if (!event.repeat) setIsPlaying((previous) => !previous);
          break;
        case 'ArrowRight':
          event.preventDefault();
          actions.stepOnce();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          actions.stepBack();
          break;
        case 'Delete':
        case 'Backspace':
          event.preventDefault();
          actions.deleteSelection();
          break;
        case 'Escape':
          setOpenPanels((previous) => new Set([...previous].filter((id) => id !== 'shortcuts')));
          setSelection([]);
          break;
        default:
          if (event.key === '?' || (event.shiftKey && event.code === 'Slash')) keyActions.current.togglePanel('shortcuts');
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [readOnly]);

  function openStoredScene(detail: SimulatorSceneDetail) {
    const state = decodeSharedState(detail.scene);
    if (!state) {
      setSceneLoadFailed(true);
      return;
    }
    setSceneLoadFailed(false);
    setTargetTile(state.targetTile);
    setSteps(state.steps ?? []);
    setGuideView(state.guideView ?? FIT_GUIDE_VIEW);
    setWalkTarget(null);
    setDoorTarget(null);
    setSelectedNpcIndex(0);
    setCamera(null);
    rebuild(state.setup, state.seed, []);
    setCurrentScene(detail.isOwner ? detail : null);
  }

  function startNewScene() {
    clearSavedScene();
    setCurrentScene(null);
    setSteps([]);
    setGuideView(FIT_GUIDE_VIEW);
    setTargetTile(null);
    setWalkTarget(null);
    setDoorTarget(null);
    setSelectedNpcIndex(0);
    setCamera(null);
    rebuild(INITIAL_SETUP, randomSeed(), []);
  }

  function toggleAttacksPaused(paused: boolean) {
    setAttacksPaused(simulation, paused);
    setFrame((previous) => previous + 1);
  }

  function runHeatmap() {
    const runs = Math.max(1, Math.min(batchRuns, 5000));
    const ticksPerRun = Math.max(1, Math.min(batchTicks, Math.floor(MAX_BATCH_TICKS / runs)));
    setHeatmap(runBatch(setup, { runs, ticksPerRun, seed, targetTile, npcIndex: activeNpcIndex }));
    setShowHeatmap(true);
    setIsPlaying(false);
  }

  async function runDespawn() {
    const runs = Math.max(1, Math.min(despawnRuns, 5000));
    const maxTicks = despawnUntilDespawn ? RUN_UNTIL_DESPAWN_CEILING_TICKS : Math.max(1, despawnMaxTicks);
    const batchSeed = despawnFreshSeeds ? randomSeed() : seed;
    const controller = new AbortController();
    despawnAbort.current = controller;
    setIsPlaying(false);
    setDespawnProgress({ completedRuns: 0, runs });

    const result = await runDespawnTest(
      setup,
      { runs, maxTicks, seed: batchSeed, npcIndex: activeNpcIndex },
      { signal: controller.signal, onProgress: setDespawnProgress },
    );

    if (despawnAbort.current !== controller) return;
    despawnAbort.current = null;
    setDespawnProgress(null);
    setDespawnResult(result);
  }

  const elapsedSeconds = (simulation.tick * SERVER_TICK_MS) / 1000;

  const panelBodies: Record<PanelId, ReactNode> = {
    rules: (
      <SimulatorControls setup={setup} rules={rules} onSetupChange={(next) => rebuild(next, seed)} />
    ),
    sequence: (
      <SequencePanel
        setup={setup}
        currentTick={simulation.tick}
        walkTarget={walkTarget}
        doorTarget={doorTarget}
        picking={picking}
        onPick={setPicking}
        onSetupChange={(next) => rebuild(next, seed)}
      />
    ),
    steps: (
      <StepsPanel
        steps={steps}
        currentTick={simulation.tick}
        onStepsChange={setSteps}
        guideView={guideView}
        onGuideViewChange={setGuideView}
        playerCount={setup.players.length}
        selectedPlayerIndex={selectedPlayerId}
        visibleTilesRef={visibleTilesRef}
      />
    ),
    view: (
      <>
        <Checkbox label="Block flags" checked={showBlockFlags} onChange={setShowBlockFlags} />
        <Checkbox label="Game map" checked={mapSettings.enabled} onChange={(enabled) => setMapSettings({ ...mapSettings, enabled })} />
        {mapSettings.enabled && (
          <>
            <NumberField
              label="Map x of tile (0, 0)"
              value={mapSettings.anchor.x}
              min={0}
              onChange={(x) => setMapSettings({ ...mapSettings, anchor: { ...mapSettings.anchor, x } })}
            />
            <NumberField
              label="Map y of tile (0, 0)"
              value={mapSettings.anchor.y}
              min={0}
              onChange={(y) => setMapSettings({ ...mapSettings, anchor: { ...mapSettings.anchor, y } })}
            />
            <NumberField
              label="Map plane"
              value={mapSettings.anchor.plane}
              min={0}
              max={MAX_PLANE}
              onChange={(plane) => setMapSettings({ ...mapSettings, anchor: { ...mapSettings.anchor, plane } })}
            />
            <Hint>
              The scene&apos;s tile (0, 0) sits on this game tile, so a scene is moved onto the map by changing these. The map
              images come from Explv&apos;s map tiles and are kept in this browser only, not in share links.
            </Hint>
          </>
        )}
        <Checkbox label="Pause attacks" checked={simulation.attacksPaused} onChange={toggleAttacksPaused} />
        <Hint>
          A splasher attacks from up to 10 tiles with line of sight, shown as a solid red line when it can attack and a dotted grey
          one when it can&apos;t. A dotted line in an NPC&apos;s colour joins it to the player it always targets. The range and
          destination overlays are switched per NPC in the NPC tool&apos;s settings.
        </Hint>
      </>
    ),
    live: (
      <>
        <StatRow label="Tick" value={`${simulation.tick} (${elapsedSeconds.toFixed(1)} s)`} />
        <StatRow label="Showing" value={simulation.npcs.length > 1 ? `NPC ${activeNpcIndex}` : 'NPC'} />
        <StatRow label="Position" value={isNpcDespawned(npc) ? 'Despawned' : formatTile(npc.tile)} />
        <StatRow label="Spawn" value={formatTile(npc.spawn)} />
        <StatRow label="Destination" value={npc.destination ? formatTile(npc.destination) : 'Idle'} />
        {npc.targetPlayerId !== null && <StatRow label="Always targets" value={`Player ${npc.targetPlayerId}`} />}
        <StatRow label="Despawn countdown (not moved)" value={isExemptFromStuckDespawn(npc) ? 'Not counting (stationary)' : `${ticksUntilStuckDespawn(simulation, npc)} ticks`} />
        <StatRow label="Combat" value={describeCombat(simulation, npc)} />
        <StatRow label="Ranges (wander / max / aggression)" value={`${npc.wanderRange} / ${npc.maxRange} / ${npc.aggressionRange}`} />
        {simulation.npcs.length > 1 && (
          <>
            <Hint>All NPCs</Hint>
            {simulation.npcs.map((other) => (
              <StatRow
                key={other.index}
                label={`NPC ${other.index}`}
                value={
                  isNpcDespawned(other)
                    ? 'Despawned'
                    : `${formatTile(other.tile)} · ${describeCombat(simulation, other)}${isExemptFromStuckDespawn(other) ? '' : ` · despawns in ${ticksUntilStuckDespawn(simulation, other)}`}`
                }
              />
            ))}
          </>
        )}
      </>
    ),
    heatmap: (
      <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <button type="button" style={buttonStyle(isPickingTarget)} onClick={() => setIsPickingTarget((previous) => !previous)}>
            {isPickingTarget ? 'Click a tile…' : 'Pick target tile'}
          </button>
          {targetTile && (
            <button type="button" style={buttonStyle(false)} onClick={() => setTargetTile(null)}>
              Clear target
            </button>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
            Runs{' '}
            <input type="number" min={1} style={smallInputStyle} value={batchRuns} onChange={(event) => setBatchRuns(Number(event.target.value) || 1)} />
          </label>
          <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
            Ticks each{' '}
            <input type="number" min={1} style={smallInputStyle} value={batchTicks} onChange={(event) => setBatchTicks(Number(event.target.value) || 1)} />
          </label>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
            Seed{' '}
            <input
              type="number"
              style={{ ...smallInputStyle, width: 130 }}
              value={seed}
              onChange={(event) => rebuild(setup, Number(event.target.value) >>> 0)}
            />
          </label>
          <button type="button" style={buttonStyle(false)} onClick={() => rebuild(setup, randomSeed())}>
            New seed
          </button>
          <button type="button" style={buttonStyle(false)} onClick={runHeatmap}>
            Run
          </button>
        </div>
        <Hint>
          {targetTile
            ? `Target tile (${targetTile.x}, ${targetTile.y}) is set; run again to measure how long the NPC takes to reach it.`
            : 'Pick a target tile to measure how long the NPC takes to reach it.'}
        </Hint>
        {heatmap && <HeatmapStats heatmap={heatmap} targetTile={targetTile} showHeatmap={showHeatmap} onShowHeatmapChange={setShowHeatmap} />}
      </>
    ),
    despawn: (
      <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
            Runs{' '}
            <input type="number" min={1} style={smallInputStyle} value={despawnRuns} onChange={(event) => setDespawnRuns(Number(event.target.value) || 1)} />
          </label>
          <label style={{ color: despawnUntilDespawn ? colors.textFaint : colors.textMuted, fontSize: '0.85rem' }}>
            Give up after (ticks){' '}
            <input
              type="number"
              min={1}
              style={smallInputStyle}
              value={despawnMaxTicks}
              disabled={despawnUntilDespawn}
              onChange={(event) => setDespawnMaxTicks(Number(event.target.value) || 1)}
            />
          </label>
          {despawnProgress ? (
            <button type="button" style={buttonStyle(false)} onClick={() => despawnAbort.current?.abort()}>
              Cancel
            </button>
          ) : (
            <button type="button" style={buttonStyle(false)} onClick={runDespawn}>
              Run
            </button>
          )}
        </div>
        <Checkbox label="Run each until it despawns" checked={despawnUntilDespawn} onChange={setDespawnUntilDespawn} />
        <Checkbox label="New random seeds on every Run" checked={despawnFreshSeeds} onChange={setDespawnFreshSeeds} />
        <Hint>
          Replays this scene from tick 0 for the selected NPC, each run with its own random seed, and records when it first
          despawns. {despawnFreshSeeds ? 'Press Run again for a fresh sample.' : 'Seeds follow the scene seed, so Run repeats the same result.'}
          {despawnUntilDespawn &&
            ` There is no tick limit, but a run still stops at ${RUN_UNTIL_DESPAWN_CEILING_TICKS.toLocaleString()} ticks (${formatDuration(RUN_UNTIL_DESPAWN_CEILING_TICKS)}) so a scene that never despawns cannot run forever.`}
        </Hint>
        {despawnProgress && (
          <StatRow label="Running…" value={`${despawnProgress.completedRuns.toLocaleString()} of ${despawnProgress.runs.toLocaleString()} runs`} />
        )}
        {despawnResult && <DespawnStats result={despawnResult} />}
      </>
    ),
    shortcuts: <ShortcutsList />,
    share: (
      <>
        <ScenesPanel
          key={currentScene?.id ?? 'unsaved'}
          encodedScene={encodedShare}
          currentScene={currentScene}
          onCurrentSceneChange={setCurrentScene}
          onOpenScene={openStoredScene}
          onStartNewScene={startNewScene}
        />
        {sceneLoadFailed && <Hint>The shared scene could not be opened; the link may be wrong, private or deleted.</Hint>}
      </>
    ),
    log: (
      <div style={{ maxHeight: 240, overflowY: 'auto', fontSize: '0.78rem', color: colors.textMuted, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        {events.length === 0 ? (
          <span style={{ color: colors.textFaint }}>Nothing yet — wanders, blocks and despawns appear here.</span>
        ) : (
          events.map((event) => <span key={event.key}>{event.text}</span>)
        )}
      </div>
    ),
  };

  const timeControls = (
    <TimeControls
      isPlaying={isPlaying}
      tick={simulation.tick}
      canStepBack={rewindDepth > 0}
      speed={speed}
      onTogglePlaying={() => setIsPlaying((previous) => !previous)}
      onStep={stepOnce}
      onStepBack={stepBack}
      onReset={resetRun}
      onSpeedChange={setSpeed}
    />
  );

  if (readOnly) {
    return (
      <div style={{ position: 'fixed', top: navBottom, left: 0, right: 0, bottom: 0, overflow: 'hidden', background: colors.bg, color: colors.text }}>
        <SimulatorCanvas
          top={viewTop}
          frame={frame}
          focusBounds={guideViewBounds(guideView, focusTileBounds(setup), simulation.players)}
          freezeCameraOnClick={false}
          camera={camera}
          onCameraChange={setCamera}
          onPointerTarget={() => {}}
          onPointerRelease={() => {}}
          onHoverTarget={(target) => setHoverTarget((previous) => (sameHoverTarget(previous, target) ? previous : target))}
          isBrushTool={false}
          onBrushPreview={() => {}}
          onBrushCommit={() => {}}
          view={{
            simulation,
            setup,
            heatmap: null,
            showHeatmap: false,
            showBlockFlags: false,
            npcOverlays: [],
            selection: [],
            marquee: null,
            selectedPlayerId: null,
            brushPreview: EMPTY_BRUSH_LINE,
            brushPreviewKind: 'wall',
            brushPreviewLow: false,
            doorSwing,
            diagonalSwing,
            hoverEdge: null,
            hoverDiagonal: null,
            pillarHoverPreview: null,
            obstacleHoverTile: null,
            hoverTile: hoverTarget?.tile ?? null,
            selectedNpcIndex: activeNpcIndex,
            targetTile,
            map: null,
          }}
        />
        {sceneLoadFailed && (
          <div style={{ position: 'absolute', top: 12, left: 12 }}>
            <Hint>This scene could not be opened; the link may be wrong, private or deleted.</Hint>
          </div>
        )}
        {camera !== null && (
          <div style={{ position: 'absolute', top: 12, right: 12 }}>
            <button type="button" style={buttonStyle(false)} onClick={() => setCamera(null)}>
              Reset view
            </button>
          </div>
        )}
        {steps.length > 0 && (
          <div style={{ position: 'absolute', left: 12, bottom: 12 }}>
            <StepPicker steps={steps} activeIndex={activeStepIndex(steps, simulation.tick)} onSelectStep={(step) => seekToTick(step.tick)} />
          </div>
        )}
        <div style={{ position: 'absolute', right: 12, bottom: 12, pointerEvents: 'none' }}>{timeControls}</div>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: navBottom,
        left: 0,
        right: 0,
        bottom: 0,
        overflow: 'hidden',
        background: colors.bg,
        color: colors.text,
      }}
      onClick={(event) => {
        if (event.target instanceof HTMLElement) event.target.closest('button')?.blur();
      }}
      onPointerUp={(event) => {
        if (event.target instanceof HTMLInputElement && event.target.type === 'range') event.target.blur();
      }}
    >
      <SimulatorCanvas
        top={viewTop}
        frame={frame}
        focusBounds={focusTileBounds(setup)}
        freezeCameraOnClick
        visibleTilesRef={visibleTilesRef}
        camera={camera}
        onCameraChange={setCamera}
        onPointerTarget={handlePointerTarget}
        onPointerRelease={finishDrag}
        onHoverTarget={(target) => setHoverTarget((previous) => (sameHoverTarget(previous, target) ? previous : target))}
        isBrushTool={isBrushSceneTool(tool)}
        onBrushPreview={setBrushPreview}
        onBrushCommit={commitBrush}
        onContextMenuRequest={openContextMenu}
        view={{
          simulation,
          setup,
          heatmap,
          showHeatmap,
          showBlockFlags,
          npcOverlays,
          selection,
          marquee,
          selectedPlayerId,
          brushPreview,
          brushPreviewKind: tool === 'door' ? 'door' : 'wall',
          brushPreviewLow: wallIsLow,
          doorSwing,
          diagonalSwing,
          hoverEdge: isBrushSceneTool(tool) && hoverTarget?.isNearEdge ? hoverTarget.nearestEdge : null,
          hoverDiagonal:
            isBrushSceneTool(tool) && hoverTarget && !hoverTarget.isNearEdge
              ? { ...hoverTarget.tile, orientation: hoverTarget.nearestDiagonal }
              : null,
          pillarHoverPreview: tool === 'pillar' && hoverTarget ? { ...hoverTarget.tile, corner: hoverTarget.nearestCorner } : null,
          obstacleHoverTile: tool === 'obstacle' && hoverTarget ? hoverTarget.tile : null,
          hoverTile: hoverTarget?.tile ?? null,
          selectedNpcIndex: activeNpcIndex,
          targetTile,
          map: mapSettings.enabled ? { anchor: mapSettings.anchor } : null,
        }}
      />

      <div
        style={{
          position: 'absolute',
          top: 58,
          left: 12,
          bottom: 96,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 10,
          overflowY: 'auto',
          scrollbarWidth: 'thin',
          pointerEvents: 'none',
        }}
      >
        <Compass top={viewTop} onTopChange={changeViewTop} onFitView={() => setCamera(null)} />
        {hasToolSettings(tool, setup, selection) && (
        <ToolSettings
          tool={tool}
          setup={setup}
          currentTick={simulation.tick}
          selection={selection}
          onDeleteSelection={deleteSelection}
          npcIndex={activeNpcIndex}
          onSelectNpc={setSelectedNpcIndex}
          onRemoveNpc={removeSelectedNpc}
          overlays={npcOverlays[activeNpcIndex] ?? ALL_OVERLAYS_VISIBLE}
          onOverlaysChange={changeOverlays}
          doorSwing={doorSwing}
          onDoorSwingChange={setDoorSwing}
          diagonalSwing={diagonalSwing}
          onDiagonalSwingChange={setDiagonalSwing}
          onRotate={rotate}
          selectedPlayerIndex={selectedPlayerId !== null && selectedPlayerId < setup.players.length ? selectedPlayerId : null}
          onSelectPlayer={setSelectedPlayerId}
          playerSpeed={selectedPlayer ? selectedPlayer.speed : null}
          onTogglePlayerSpeed={togglePlayerSpeed}
          pathTick={pathTick}
          onPathTickChange={setPathTick}
          walkNow={walkNow}
          onWalkNowChange={setWalkNow}
          onSetupChange={(next) => rebuild(next, seed)}
          labelText={labelText}
          onLabelTextChange={setLabelText}
        />
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          bottom: 84,
          left: 12,
          right: 300,
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <Hint>
          Scroll to zoom · right or middle drag to pan · Ctrl + click selects · Ctrl + Shift + click removes · right click opens a menu · Del deletes the selection · ? lists every shortcut
          {hoverTarget ? ` · ${describeHoveredTile(hoverTarget.tile, heatmap)}` : ''}
        </Hint>
      </div>

      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {PANELS.map((panel) => (
          <PanelToggle
            key={panel.id}
            glyph={panel.glyph}
            title={panel.title}
            isOpen={openPanels.has(panel.id)}
            onToggle={() => togglePanel(panel.id)}
          />
        ))}

      </div>

      <div
        style={{
          position: 'absolute',
          top: 12,
          right: 70,
          bottom: 140,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 10,
          overflowY: 'auto',
          scrollbarWidth: 'thin',
          pointerEvents: 'none',
        }}
      >
        {PANELS.filter((panel) => openPanels.has(panel.id)).map((panel) => (
          <div key={panel.id} style={{ pointerEvents: 'auto' }}>
            <PanelCard title={panel.title}>{panelBodies[panel.id]}</PanelCard>
          </div>
        ))}
      </div>

      <div style={{ position: 'absolute', left: '50%', bottom: 12, transform: 'translateX(-50%)', pointerEvents: 'none' }}>
        <SceneToolBar tool={tool} variantByGroup={variantByGroup} onSelectGroup={selectGroup} onSelectTool={chooseTool} />
      </div>

      <div style={{ position: 'absolute', right: 76, bottom: 12, pointerEvents: 'none' }}>
        {timeControls}
      </div>

      {contextMenu && contextMenuView && (
        <SimulatorContextMenu
          x={contextMenu.point.x}
          y={contextMenu.point.y}
          actions={contextMenuView.actions}
          label={contextMenuView.label}
          onAction={runContextMenuAction}
          onApplyLabel={applyContextMenuLabel}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
}
