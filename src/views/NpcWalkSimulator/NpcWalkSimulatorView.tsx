import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { runBatch } from '../../simulator/batch';
import type { BatchResult } from '../../simulator/batch';
import { DEFAULT_WALK_RULES, SERVER_TICK_MS } from '../../simulator/rules';
import { advanceTick, createSimulation, isNpcDespawned, isNpcInCombat, sendPlayerTo, setAttacksPaused } from '../../simulator/simulation';
import type { NpcState, SimulationSetup, SimulationState } from '../../simulator/simulation';
import { sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { colors, fontSerif } from '../../theme';
import { EDITOR_TOOLS, applyEditorTool } from './editorTools';
import type { EditorTool } from './editorTools';
import { describeEvent } from './eventLog';
import type { PointerTarget } from './pointerTarget';
import { CELL_SIZE } from './drawSimulation';
import SimulatorCanvas from './SimulatorCanvas';
import SimulatorControls from './SimulatorControls';

const GRID_SIZE = 25;
const MAX_LOGGED_EVENTS = 80;
const MAX_BATCH_TICKS = 5_000_000;
const PLAYBACK_SPEEDS = [1, 2, 5, 10, 25];

const INITIAL_SETUP: SimulationSetup = {
  width: GRID_SIZE,
  height: GRID_SIZE,
  blockedTiles: [],
  walls: [],
  npcs: [{ spawn: { x: 12, y: 12 } }],
  players: [],
  rules: DEFAULT_WALK_RULES,
};

interface LoggedEvent {
  key: number;
  text: string;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function buttonStyle(active: boolean): CSSProperties {
  return {
    background: active ? colors.accent : colors.panelHover,
    border: `1px solid ${active ? colors.accent : colors.borderStrong}`,
    borderRadius: 6,
    color: active ? '#fff' : colors.textMuted,
    padding: '0.35rem 0.75rem',
    cursor: 'pointer',
    fontSize: '0.85rem',
    fontFamily: fontSerif,
    fontWeight: 700,
  };
}

const smallInputStyle: CSSProperties = {
  background: colors.inputBg,
  border: `1px solid ${colors.inputBorder}`,
  borderRadius: 4,
  color: colors.text,
  padding: '0.25rem 0.4rem',
  width: 90,
};

interface PanelProps {
  title: string;
  children: ReactNode;
}

function Panel({ title, children }: PanelProps) {
  return (
    <section
      style={{
        background: colors.panel,
        border: `1px solid ${colors.border}`,
        borderRadius: 8,
        padding: '0.85rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <h2 style={{ margin: 0, fontFamily: fontSerif, fontSize: '1rem', color: colors.text }}>{title}</h2>
      {children}
    </section>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', fontSize: '0.85rem' }}>
      <span style={{ color: colors.textFaint }}>{label}</span>
      <span style={{ color: colors.text }}>{value}</span>
    </div>
  );
}

function describeCombat(simulation: SimulationState, npc: NpcState): string {
  if (isNpcDespawned(npc)) return 'Despawned';
  if (isNpcInCombat(simulation, npc)) return npc.combatMode === 'none' ? 'In combat' : `In combat, ${npc.combatMode}`;
  return npc.recoveringFromCombat ? 'Standing still after combat' : 'Not in combat';
}

function formatTile(tile: Tile): string {
  return `(${tile.x}, ${tile.y})`;
}

function formatPercent(part: number, whole: number): string {
  return whole === 0 ? '–' : `${((part / whole) * 100).toFixed(1)}%`;
}

export default function NpcWalkSimulatorView() {
  const [setup, setSetup] = useState<SimulationSetup>(INITIAL_SETUP);
  const [seed, setSeed] = useState(randomSeed);
  const [simulation, setSimulation] = useState(() => createSimulation(INITIAL_SETUP, seed));
  const [frame, setFrame] = useState(0);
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

  const rules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const npc = simulation.npcs[0];

  function rebuild(nextSetup: SimulationSetup, nextSeed: number) {
    setSetup(nextSetup);
    setSeed(nextSeed);
    setSimulation(createSimulation(nextSetup, nextSeed));
    setEvents([]);
    setHeatmap(null);
    setSelectedPlayerId(null);
    setFrame((previous) => previous + 1);
  }

  const stepSimulation = useCallback(() => {
    const tickEvents = advanceTick(simulation);
    const logged = tickEvents
      .filter((event) => event.type !== 'npc-moved')
      .map((event, index) => ({ key: simulation.tick * 100 + index, text: `[${simulation.tick}] ${describeEvent(event)}` }));
    if (logged.length > 0) {
      setEvents((previous) => [...logged.reverse(), ...previous].slice(0, MAX_LOGGED_EVENTS));
    }
    setFrame((previous) => previous + 1);
  }, [simulation]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalId = setInterval(stepSimulation, SERVER_TICK_MS / speed);
    return () => clearInterval(intervalId);
  }, [isPlaying, speed, stepSimulation]);

  function handlePointerTarget(target: PointerTarget, isDragContinuation: boolean) {
    const { tile } = target;
    if (tool === 'move-player') {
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
    const nextSetup = applyEditorTool(setup, tool, target);
    if (nextSetup !== setup) rebuild(nextSetup, seed);
  }

  function toggleAttacksPaused(paused: boolean) {
    setAttacksPaused(simulation, paused);
    setFrame((previous) => previous + 1);
  }

  function runHeatmap() {
    const runs = Math.max(1, Math.min(batchRuns, 5000));
    const ticksPerRun = Math.max(1, Math.min(batchTicks, Math.floor(MAX_BATCH_TICKS / runs)));
    setHeatmap(runBatch(setup, { runs, ticksPerRun, seed }));
    setShowHeatmap(true);
    setIsPlaying(false);
  }

  const elapsedSeconds = (simulation.tick * SERVER_TICK_MS) / 1000;

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '1.5rem 1rem 3rem', color: colors.text }}>
      <h1 style={{ fontFamily: fontSerif, margin: '0 0 0.4rem' }}>NPC random walk simulator</h1>
      <p style={{ color: colors.textMuted, margin: '0 0 1.25rem', maxWidth: 780, lineHeight: 1.5 }}>
        Place an NPC, walls (which sit on the edge between two tiles), obstacles, players and blockers, then watch the NPC wander tick by tick or run thousands of ticks to
        see which tiles it favours. Blocking works on tiles: whoever enters a tile sets it, whoever leaves clears it.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 420px', maxWidth: setup.width * CELL_SIZE + 2, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {EDITOR_TOOLS.map((entry) => (
              <button key={entry.tool} type="button" style={buttonStyle(tool === entry.tool)} onClick={() => setTool(entry.tool)}>
                {entry.label}
              </button>
            ))}
          </div>

          <SimulatorCanvas
            frame={frame}
            onPointerTarget={handlePointerTarget}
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
            }}
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', alignItems: 'center' }}>
            <button type="button" style={buttonStyle(isPlaying)} onClick={() => setIsPlaying((previous) => !previous)}>
              {isPlaying ? 'Pause' : 'Play'}
            </button>
            <button type="button" style={buttonStyle(false)} onClick={() => { setIsPlaying(false); stepSimulation(); }}>
              Step
            </button>
            <button type="button" style={buttonStyle(false)} onClick={() => { setIsPlaying(false); rebuild(setup, seed); }}>
              Reset
            </button>
            <select
              aria-label="Playback speed"
              style={{ ...smallInputStyle, width: 'auto' }}
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
            >
              {PLAYBACK_SPEEDS.map((option) => (
                <option key={option} value={option}>{option}× speed</option>
              ))}
            </select>
            <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
              <input type="checkbox" checked={showBlockFlags} onChange={(event) => setShowBlockFlags(event.target.checked)} />
              Show block flags
            </label>
            <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
              <input type="checkbox" checked={simulation.attacksPaused} onChange={(event) => toggleAttacksPaused(event.target.checked)} />
              Pause attacks
            </label>
            <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
              <input type="checkbox" checked={showWanderRange} onChange={(event) => setShowWanderRange(event.target.checked)} />
              Wander range
            </label>
            <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
              <input type="checkbox" checked={showMaxRange} onChange={(event) => setShowMaxRange(event.target.checked)} />
              Max range
            </label>
            <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
              <input type="checkbox" checked={showAggressionRange} onChange={(event) => setShowAggressionRange(event.target.checked)} />
              Aggression range
            </label>
          </div>
        </div>

        <div style={{ flex: '1 1 320px', maxWidth: 440, display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <Panel title="Rules">
            <SimulatorControls setup={setup} rules={rules} onSetupChange={(next) => rebuild(next, seed)} />
          </Panel>

          <Panel title="Live state">
            <StatRow label="Tick" value={`${simulation.tick} (${elapsedSeconds.toFixed(1)} s)`} />
            <StatRow label="NPC" value={isNpcDespawned(npc) ? 'Despawned' : formatTile(npc.tile)} />
            <StatRow label="Destination" value={npc.destination ? formatTile(npc.destination) : 'Idle'} />
            <StatRow label="Blocked for" value={`${npc.blockedTicks} ticks`} />
            <StatRow label="Combat" value={describeCombat(simulation, npc)} />
            <StatRow label="Ranges (wander / max / aggression)" value={`${npc.wanderRange} / ${npc.maxRange} / ${npc.aggressionRange}`} />
          </Panel>

          <Panel title="Heatmap run">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
                Runs{' '}
                <input
                  type="number"
                  min={1}
                  style={smallInputStyle}
                  value={batchRuns}
                  onChange={(event) => setBatchRuns(Number(event.target.value) || 1)}
                />
              </label>
              <label style={{ color: colors.textMuted, fontSize: '0.85rem' }}>
                Ticks each{' '}
                <input
                  type="number"
                  min={1}
                  style={smallInputStyle}
                  value={batchTicks}
                  onChange={(event) => setBatchTicks(Number(event.target.value) || 1)}
                />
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
            {heatmap && (
              <>
                <label style={{ color: colors.textMuted, fontSize: '0.85rem', display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                  <input type="checkbox" checked={showHeatmap} onChange={(event) => setShowHeatmap(event.target.checked)} />
                  Show heatmap
                </label>
                <StatRow label="Ticks simulated" value={heatmap.ticksSimulated.toLocaleString()} />
                <StatRow label="Ticks spent blocked" value={formatPercent(heatmap.blockedTicks, heatmap.ticksSimulated)} />
                <StatRow label="Despawns" value={heatmap.despawns.toLocaleString()} />
                <StatRow label="Farthest from spawn" value={`${heatmap.maxDistanceFromSpawn} tiles`} />
              </>
            )}
          </Panel>

          <Panel title="Event log">
            <div style={{ maxHeight: 200, overflowY: 'auto', fontSize: '0.78rem', color: colors.textMuted, display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
              {events.length === 0 ? (
                <span style={{ color: colors.textFaint }}>Nothing yet — wanders, blocks and despawns appear here.</span>
              ) : (
                events.map((event) => <span key={event.key}>{event.text}</span>)
              )}
            </div>
          </Panel>
        </div>
      </div>

      <p style={{ color: colors.textFaint, fontSize: '0.78rem', marginTop: '1.5rem', maxWidth: 780, lineHeight: 1.5 }}>
        On the grid: orange dashes are the wander range, yellow dots the max range and red dots the aggression range (a plus shape: one tile past the max range straight out from each side, no corners).
        A splasher attacks from up to 10 tiles with line of sight (a solid red line means it can attack, a dotted grey one means it can't); attacked from inside the aggression range the NPC walks to a tile beside the
        attacker, attacked from outside it runs straight away until it reaches the edge of its max range.
        {' '}Movement rules are based on{' '}
        <a href="https://osrs-docs.com/" style={{ color: colors.link }}>osrs-docs.com</a> and the{' '}
        <a href="https://oldschool.runescape.wiki/w/Pathfinding" style={{ color: colors.link }}>OSRS Wiki pathfinding page</a>.
        The step order follows RuneLite&apos;s <code>WorldArea</code>. Details the sources leave open — the wander chance,
        where destinations are measured from, and NPC and player processing order — are adjustable above.
      </p>
    </div>
  );
}
