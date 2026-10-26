import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { runBatch } from '../../simulator/batch';
import type { BatchResult, TickSummary } from '../../simulator/batch';
import { DEFAULT_WALK_RULES, SERVER_TICK_MS } from '../../simulator/rules';
import {
  advanceTick,
  createSimulation,
  isNpcDespawned,
  isNpcFrozen,
  isNpcInCombat,
  isNpcStunned,
  restoreSimulation,
  sendPlayerTo,
  setAttacksPaused,
  setPlayerSpeed,
  snapshotSimulation,
} from '../../simulator/simulation';
import type { NpcState, SimulationSetup, SimulationSnapshot, SimulationState } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import CopyableField from '../../components/CopyableField';
import { colors } from '../../theme';
import BottomBar from './BottomBar';
import type { DoorSwingChoice, WallHeight } from './BottomBar';
import type { Camera, CompassDirection } from './camera';
import Compass from './Compass';
import { loadViewTop, saveViewTop } from './viewOrientation';
import { tileKey } from '../../simulator/grid';
import type { DiagonalSwing, DoorTarget } from '../../simulator/grid';
import {
  applyEditorTool,
  findDoorTargetAt,
  findNpcIndexAt,
  withDiagonalDoors,
  withDiagonalWalls,
  withDoors,
  withoutNpc,
  withWalls,
} from './editorTools';
import type { EditorTool } from './editorTools';
import { describeEvent } from './eventLog';
import { PanelCard, PanelToggle } from './FloatingPanel';
import type { PointerTarget } from './pointerTarget';
import SimulatorCanvas from './SimulatorCanvas';
import SequencePanel from './SequencePanel';
import type { PickMode } from './SequencePanel';
import SimulatorControls from './SimulatorControls';
import { clearSavedScene, loadSavedScene, saveScene } from './sceneStorage';
import { MAX_RECOMMENDED_SHARE_LENGTH, encodeSharedState, readSharedStateFromLocation, shareUrlFor } from './shareLink';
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

type PanelId = 'rules' | 'sequence' | 'view' | 'live' | 'heatmap' | 'log' | 'share';

const PANELS: ReadonlyArray<{ id: PanelId; glyph: string; title: string }> = [
  { id: 'rules', glyph: '⚙', title: 'Rules' },
  { id: 'sequence', glyph: '⏱', title: 'Action sequence' },
  { id: 'view', glyph: '◐', title: 'Display' },
  { id: 'live', glyph: '◎', title: 'Live state' },
  { id: 'heatmap', glyph: '▦', title: 'Heatmap run' },
  { id: 'log', glyph: '☰', title: 'Event log' },
  { id: 'share', glyph: '↗', title: 'Share' },
];

interface LoggedEvent {
  key: number;
  text: string;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

const checkboxLabelStyle: CSSProperties = {
  color: colors.textMuted,
  fontSize: '0.85rem',
  display: 'flex',
  gap: '0.4rem',
  alignItems: 'center',
};

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', fontSize: '0.85rem' }}>
      <span style={{ color: colors.textFaint }}>{label}</span>
      <span style={{ color: colors.text, textAlign: 'right' }}>{value}</span>
    </div>
  );
}

function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label style={checkboxLabelStyle}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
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

export default function NpcWalkSimulatorView() {
  useLockedPageScroll();
  const navBottom = useNavBottom();

  const [sharedState] = useState(() => readSharedStateFromLocation() ?? loadSavedScene());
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
  const [tool, setTool] = useState<EditorTool>('wall');
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [heatmap, setHeatmap] = useState<BatchResult | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showBlockFlags, setShowBlockFlags] = useState(false);
  const [showWanderRange, setShowWanderRange] = useState(true);
  const [showMaxRange, setShowMaxRange] = useState(true);
  const [showAggressionRange, setShowAggressionRange] = useState(true);
  const [batchRuns, setBatchRuns] = useState(200);
  const [batchTicks, setBatchTicks] = useState(1000);
  const [brushPreview, setBrushPreview] = useState<BrushLine>(EMPTY_BRUSH_LINE);
  const [selectedNpcIndex, setSelectedNpcIndex] = useState(0);
  const [wallHeight, setWallHeight] = useState<WallHeight>('full');
  const [targetTile, setTargetTile] = useState<Tile | null>(sharedState?.targetTile ?? null);
  const [doorSwing, setDoorSwing] = useState<DoorSwingChoice>({ hingeAtEnd: false, swingsHigh: false });
  const [diagonalSwing, setDiagonalSwing] = useState<DiagonalSwing>('down');
  const [hoverTarget, setHoverTarget] = useState<PointerTarget | null>(null);
  const [walkTarget, setWalkTarget] = useState<Tile | null>(null);
  const [doorTarget, setDoorTarget] = useState<DoorTarget | null>(null);
  const [picking, setPicking] = useState<PickMode | null>(null);
  const [openPanels, setOpenPanels] = useState<ReadonlySet<PanelId>>(new Set());

  const rules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const activeNpcIndex = Math.min(selectedNpcIndex, setup.npcs.length - 1);
  const npc = simulation.npcs[activeNpcIndex];
  const selectedPlayer = selectedPlayerId === null ? undefined : simulation.players.find((player) => player.id === selectedPlayerId);

  function rebuild(nextSetup: SimulationSetup, nextSeed: number) {
    setSetup(nextSetup);
    setSeed(nextSeed);
    setSimulation(createSimulation(nextSetup, nextSeed));
    rewindHistory.current = [];
    setRewindDepth(0);
    setEvents([]);
    setHeatmap(null);
    setSelectedPlayerId(null);
    setFrame((previous) => previous + 1);
  }

  const encodedShare = useMemo(() => encodeSharedState({ setup, seed, targetTile }), [setup, seed, targetTile]);
  const isShareTooLong = encodedShare.length > MAX_RECOMMENDED_SHARE_LENGTH;

  useEffect(() => {
    saveScene(encodedShare);
  }, [encodedShare]);

  useEffect(() => {
    if (isShareTooLong) return;
    window.history.replaceState(window.history.state, '', shareUrlFor(encodedShare));
  }, [encodedShare, isShareTooLong]);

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

  function handlePointerTarget(target: PointerTarget, isDragContinuation: boolean, isEraseModifier: boolean) {
    const { tile } = target;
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
    const activeTool: EditorTool = isEraseModifier ? 'erase' : tool;
    if (activeTool === 'target') {
      if (!isDragContinuation) setTargetTile(tile);
      return;
    }
    if ((activeTool === 'door' || activeTool === 'diagonal-door') && isDragContinuation) return;
    if (activeTool === 'erase' && targetTile && sameTile(targetTile, tile)) setTargetTile(null);

    if (activeTool === 'npc-move' || activeTool === 'npc-spawn') {
      const liveNpc = simulation.npcs.find((candidate) => sameTile(candidate.tile, tile));
      const indexHere = liveNpc ? liveNpc.index : findNpcIndexAt(setup, tile);
      if (indexHere !== null) {
        setSelectedNpcIndex(indexHere);
        return;
      }
    }

    if (activeTool === 'move-player') {
      if (isDragContinuation) return;
      const playerHere = simulation.players.find((player) => sameTile(player.tile, tile));
      if (playerHere) {
        setSelectedPlayerId(playerHere.id);
      } else if (selectedPlayerId !== null) {
        sendPlayerTo(simulation, selectedPlayerId, tile);
        setFrame((previous) => previous + 1);
      }
      return;
    }

    const nextSetup = applyEditorTool(setup, activeTool, target, { low: wallHeight === 'low', selectedNpc: activeNpcIndex, doorSwing, diagonalSwing });
    if (nextSetup === setup) return;
    if (activeTool === 'npc-add') setSelectedNpcIndex(nextSetup.npcs.length - 1);
    rebuild(nextSetup, seed);
  }

  function commitBrush(line: BrushLine) {
    const nextSetup =
      tool === 'door'
        ? withDiagonalDoors(
            withDoors(setup, line.edges, doorSwing),
            line.diagonals.map((diagonal) => ({ ...diagonal, open: false, swing: diagonalSwing })),
          )
        : withDiagonalWalls(withWalls(setup, line.edges, wallHeight === 'low'), line.diagonals, wallHeight === 'low');
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function removeSelectedNpc() {
    const nextSetup = withoutNpc(setup, activeNpcIndex);
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function togglePlayerSpeed() {
    if (!selectedPlayer) return;
    const nextSpeed = selectedPlayer.speed === 2 ? 1 : 2;
    setPlayerSpeed(simulation, selectedPlayer.id, nextSpeed);
    setSetup({
      ...setup,
      players: setup.players.map((player, index) => (index === selectedPlayer.id ? { ...player, speed: nextSpeed } : player)),
    });
    setFrame((previous) => previous + 1);
  }

  function startNewScene() {
    clearSavedScene();
    setTargetTile(null);
    setWalkTarget(null);
    setDoorTarget(null);
    setSelectedNpcIndex(0);
    setCamera(null);
    rebuild(INITIAL_SETUP, randomSeed());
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

  const elapsedSeconds = (simulation.tick * SERVER_TICK_MS) / 1000;

  const panelBodies: Record<PanelId, ReactNode> = {
    rules: (
      <SimulatorControls
        setup={setup}
        rules={rules}
        npcIndex={activeNpcIndex}
        onSelectNpc={setSelectedNpcIndex}
        onRemoveNpc={removeSelectedNpc}
        onSetupChange={(next) => rebuild(next, seed)}
      />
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
    view: (
      <>
        <Checkbox label="Wander range" checked={showWanderRange} onChange={setShowWanderRange} />
        <Checkbox label="Max range" checked={showMaxRange} onChange={setShowMaxRange} />
        <Checkbox label="Aggression range" checked={showAggressionRange} onChange={setShowAggressionRange} />
        <Checkbox label="Block flags" checked={showBlockFlags} onChange={setShowBlockFlags} />
        <Checkbox label="Pause attacks" checked={simulation.attacksPaused} onChange={toggleAttacksPaused} />
        <Hint>
          Orange dashes are the wander range, yellow dots the max range and red dots the aggression range (a plus shape: one tile past
          the max range straight out from each side, no corners). A splasher attacks from up to 10 tiles with line of sight, shown as a
          solid red line when it can attack and a dotted grey one when it can&apos;t.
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
        <StatRow label="Blocked for" value={`${npc.blockedTicks} ticks`} />
        <StatRow label="Combat" value={describeCombat(simulation, npc)} />
        <StatRow label="Ranges (wander / max / aggression)" value={`${npc.wanderRange} / ${npc.maxRange} / ${npc.aggressionRange}`} />
        {simulation.npcs.length > 1 && (
          <>
            <Hint>All NPCs</Hint>
            {simulation.npcs.map((other) => (
              <StatRow
                key={other.index}
                label={`NPC ${other.index}`}
                value={isNpcDespawned(other) ? 'Despawned' : `${formatTile(other.tile)} · ${describeCombat(simulation, other)}`}
              />
            ))}
          </>
        )}
      </>
    ),
    heatmap: (
      <>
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
            : 'Pick the Target tile tool and click a tile to measure how long the NPC takes to reach it.'}
        </Hint>
        {heatmap && <HeatmapStats heatmap={heatmap} targetTile={targetTile} showHeatmap={showHeatmap} onShowHeatmapChange={setShowHeatmap} />}
      </>
    ),
    share: (
      <>
        <CopyableField
          label="Link to this setup"
          value={shareUrlFor(encodedShare)}
          hint="Opens with the same walls, obstacles, players and their action sequences, NPC ranges, rules, seed and target tile, starting from tick 0. The address bar keeps updating as you edit, so you can also copy it from there."
        />
        <button type="button" style={buttonStyle(false)} onClick={startNewScene} title="Clears the saved scene and starts again with one NPC">
          Start a new scene
        </button>
        <Hint>Every edit is saved in this browser, so reloading the page brings your scene back.</Hint>
        {isShareTooLong && (
          <Hint>
            This setup is too large for a reliable link, so the address bar is no longer updated. Remove some walls or obstacles
            to share it.
          </Hint>
        )}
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
    >
      <SimulatorCanvas
        top={viewTop}
        frame={frame}
        camera={camera}
        onCameraChange={setCamera}
        onPointerTarget={handlePointerTarget}
        onHoverTarget={(target) => setHoverTarget((previous) => (sameHoverTarget(previous, target) ? previous : target))}
        isBrushTool={tool === 'wall' || tool === 'door'}
        onBrushPreview={setBrushPreview}
        onBrushCommit={commitBrush}
        view={{
          simulation,
          setup,
          heatmap,
          showHeatmap,
          showBlockFlags,
          showWanderRange,
          showMaxRange,
          showAggressionRange,
          selectedPlayerId,
          brushPreview,
          brushPreviewKind: tool === 'door' ? 'door' : 'wall',
          brushPreviewLow: wallHeight === 'low',
          doorSwing,
          diagonalSwing,
          doorHoverEdge: tool === 'door' && hoverTarget?.isNearEdge ? hoverTarget.nearestEdge : null,
          doorHoverDiagonal:
            tool === 'door' && hoverTarget && !hoverTarget.isNearEdge
              ? { ...hoverTarget.tile, orientation: hoverTarget.nearestDiagonal }
              : null,
          selectedNpcIndex: activeNpcIndex,
          targetTile,
        }}
      />

      <Compass top={viewTop} onTopChange={changeViewTop} />

      <div
        style={{
          position: 'absolute',
          bottom: 84,
          left: 12,
          right: 76,
          textAlign: 'center',
          pointerEvents: 'none',
        }}
      >
        <Hint>
          Scroll to zoom · right or middle drag, or Space + drag, to pan · Ctrl + click erases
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
          bottom: 84,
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

      <BottomBar
        tool={tool}
        onToolChange={setTool}
        isPlaying={isPlaying}
        onTogglePlaying={() => setIsPlaying((previous) => !previous)}
        onStep={() => {
          setIsPlaying(false);
          stepSimulation();
        }}
        onStepBack={stepBack}
        canStepBack={rewindDepth > 0}
        tick={simulation.tick}
        onReset={() => {
          setIsPlaying(false);
          rebuild(setup, seed);
        }}
        speed={speed}
        onSpeedChange={setSpeed}
        onFitView={() => setCamera(null)}
        wallHeight={wallHeight}
        onWallHeightChange={setWallHeight}
        doorSwing={doorSwing}
        onDoorSwingChange={setDoorSwing}
        diagonalSwing={diagonalSwing}
        onDiagonalSwingChange={setDiagonalSwing}
        selectedPlayerSpeed={selectedPlayer ? selectedPlayer.speed : null}
        onTogglePlayerSpeed={togglePlayerSpeed}
      />
    </div>
  );
}
