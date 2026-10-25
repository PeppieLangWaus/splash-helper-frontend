import type { BatchResult } from '../../simulator/batch';
import { nearestMeleeTile } from '../../simulator/combat';
import { predictPath } from '../../simulator/followStep';
import { hasLineOfSightToFootprint } from '../../simulator/lineOfSight';
import { extractCheckpoints } from '../../simulator/playerPathing';
import { retreatDirection } from '../../simulator/retreat';
import { isNpcDespawned, isNpcInCombat } from '../../simulator/simulation';
import type { NpcState, PlayerState, SimulationSetup, SimulationState } from '../../simulator/simulation';
import { chebyshevDistance, sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { colors } from '../../theme';

export const CELL_SIZE = 24;

const OBSTACLE_COLOR = '#5c4a38';
const WALL_COLOR = '#e0b97a';
const BLOCK_FLAG_COLOR = 'rgba(220, 38, 38, 0.28)';
const REGULAR_PLAYER_COLOR = '#60a5fa';
const BLOCKER_COLOR = '#f87171';

export interface SimulationView {
  simulation: SimulationState;
  setup: SimulationSetup;
  heatmap: BatchResult | null;
  showHeatmap: boolean;
  showBlockFlags: boolean;
  showWanderRange: boolean;
  showMaxRange: boolean;
  showAggressionRange: boolean;
  selectedPlayerId: number | null;
}

interface TileGeometry {
  left: (tile: Tile) => number;
  top: (tile: Tile) => number;
  centre: (tile: Tile) => [number, number];
}

function geometryFor(setup: SimulationSetup): TileGeometry {
  const left = (tile: Tile) => tile.x * CELL_SIZE;
  const top = (tile: Tile) => (setup.height - 1 - tile.y) * CELL_SIZE;
  return { left, top, centre: (tile) => [left(tile) + CELL_SIZE / 2, top(tile) + CELL_SIZE / 2] };
}

export function drawSimulation(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { simulation, setup } = view;
  const geometry = geometryFor(setup);
  const { left, top } = geometry;

  ctx.clearRect(0, 0, setup.width * CELL_SIZE, setup.height * CELL_SIZE);
  ctx.fillStyle = colors.panelAlt;
  ctx.fillRect(0, 0, setup.width * CELL_SIZE, setup.height * CELL_SIZE);

  if (view.showHeatmap && view.heatmap) drawHeatmap(ctx, view.heatmap, geometry);
  drawGridLines(ctx, setup);

  ctx.fillStyle = OBSTACLE_COLOR;
  for (const obstacle of setup.blockedTiles) ctx.fillRect(left(obstacle), top(obstacle), CELL_SIZE, CELL_SIZE);

  if (view.showBlockFlags) {
    ctx.fillStyle = BLOCK_FLAG_COLOR;
    simulation.grid.entityBlocked.forEach((blocked, index) => {
      if (!blocked) return;
      const tile = { x: index % setup.width, y: Math.floor(index / setup.width) };
      ctx.fillRect(left(tile), top(tile), CELL_SIZE, CELL_SIZE);
    });
  }

  for (const npc of simulation.npcs) {
    if (view.showAggressionRange) drawAggressionRange(ctx, setup, npc, colors.dangerText);
    if (view.showMaxRange) drawRangeBox(ctx, setup, npc.spawn, npc.maxRange, colors.warningText, [2, 4], 1.5, geometry);
    if (view.showWanderRange) drawRangeBox(ctx, setup, npc.spawn, npc.wanderRange, colors.accentText, [6, 4], 2, geometry);
  }
  drawWalls(ctx, setup, geometry);

  drawAttackLines(ctx, simulation, geometry);
  for (const player of simulation.players) {
    const color = player.kind === 'blocker' ? BLOCKER_COLOR : REGULAR_PLAYER_COLOR;
    drawPlannedPath(ctx, simulation, player.tile, 1, player.route, color, geometry, [4, 3]);
  }
  for (const npc of simulation.npcs) {
    if (isNpcDespawned(npc)) continue;
    if (npc.destination) {
      drawPlannedPath(ctx, simulation, npc.tile, npc.size, [npc.destination], colors.warningText, geometry, []);
    }
    drawCombatIntent(ctx, simulation, npc, geometry);
  }

  drawPlayers(ctx, view, geometry);
  for (const npc of simulation.npcs) drawNpc(ctx, simulation, npc, geometry);
}

function drawGridLines(ctx: CanvasRenderingContext2D, setup: SimulationSetup): void {
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1;
  for (let x = 0; x <= setup.width; x++) {
    ctx.beginPath();
    ctx.moveTo(x * CELL_SIZE + 0.5, 0);
    ctx.lineTo(x * CELL_SIZE + 0.5, setup.height * CELL_SIZE);
    ctx.stroke();
  }
  for (let y = 0; y <= setup.height; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * CELL_SIZE + 0.5);
    ctx.lineTo(setup.width * CELL_SIZE, y * CELL_SIZE + 0.5);
    ctx.stroke();
  }
}

function drawHeatmap(ctx: CanvasRenderingContext2D, heatmap: BatchResult, { left, top }: TileGeometry): void {
  const maxVisits = Math.max(...heatmap.visits, 1);
  ctx.fillStyle = colors.accentText;
  heatmap.visits.forEach((visits, index) => {
    if (visits === 0) return;
    ctx.globalAlpha = 0.15 + 0.75 * Math.sqrt(visits / maxVisits);
    const tile = { x: index % heatmap.width, y: Math.floor(index / heatmap.width) };
    ctx.fillRect(left(tile), top(tile), CELL_SIZE, CELL_SIZE);
  });
  ctx.globalAlpha = 1;
}

function drawWalls(ctx: CanvasRenderingContext2D, setup: SimulationSetup, { left, top }: TileGeometry): void {
  ctx.strokeStyle = WALL_COLOR;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const wall of setup.walls ?? []) {
    ctx.beginPath();
    if (wall.side === 'east') {
      const x = left(wall) + CELL_SIZE;
      ctx.moveTo(x, top(wall));
      ctx.lineTo(x, top(wall) + CELL_SIZE);
    } else {
      const y = top(wall);
      ctx.moveTo(left(wall), y);
      ctx.lineTo(left(wall) + CELL_SIZE, y);
    }
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawRangeBox(
  ctx: CanvasRenderingContext2D,
  setup: SimulationSetup,
  spawn: Tile,
  range: number,
  color: string,
  dash: number[],
  lineWidth: number,
  { left, top }: TileGeometry,
): void {
  const minX = Math.max(spawn.x - range, 0);
  const maxX = Math.min(spawn.x + range, setup.width - 1);
  const minY = Math.max(spawn.y - range, 0);
  const maxY = Math.min(spawn.y + range, setup.height - 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);
  ctx.strokeRect(
    left({ x: minX, y: maxY }) + 1,
    top({ x: minX, y: maxY }) + 1,
    (maxX - minX + 1) * CELL_SIZE - 2,
    (maxY - minY + 1) * CELL_SIZE - 2,
  );
  ctx.setLineDash([]);
}

function drawAttackLines(ctx: CanvasRenderingContext2D, simulation: SimulationState, { centre }: TileGeometry): void {
  ctx.lineWidth = 1;
  for (const player of simulation.players) {
    const attack = player.attack;
    const npc = attack ? simulation.npcs[attack.npcIndex] : undefined;
    if (!attack || !npc || isNpcDespawned(npc)) continue;

    const canAttack =
      chebyshevDistance(player.tile, npc.tile) <= attack.range &&
      hasLineOfSightToFootprint(simulation.grid, player.tile, npc.tile, npc.size);
    ctx.strokeStyle = canAttack ? colors.dangerText : colors.textFaint;
    ctx.globalAlpha = canAttack ? 0.55 : 0.4;
    ctx.setLineDash(canAttack ? [] : [3, 4]);
    ctx.beginPath();
    ctx.moveTo(...centre(player.tile));
    ctx.lineTo(...centre(npc.tile));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function drawAggressionRange(ctx: CanvasRenderingContext2D, setup: SimulationSetup, npc: NpcState, color: string): void {
  const { spawn, maxRange, aggressionRange } = npc;
  const clampX = (x: number) => Math.max(0, Math.min(setup.width, x));
  const clampY = (y: number) => Math.max(0, Math.min(setup.height, y));
  const innerLeft = spawn.x - maxRange;
  const innerRight = spawn.x + maxRange + 1;
  const innerBottom = spawn.y - maxRange;
  const innerTop = spawn.y + maxRange + 1;
  const outerLeft = spawn.x - aggressionRange;
  const outerRight = spawn.x + aggressionRange + 1;
  const outerBottom = spawn.y - aggressionRange;
  const outerTop = spawn.y + aggressionRange + 1;

  const outline: Array<[number, number]> = [
    [innerLeft, outerTop],
    [innerRight, outerTop],
    [innerRight, innerTop],
    [outerRight, innerTop],
    [outerRight, innerBottom],
    [innerRight, innerBottom],
    [innerRight, outerBottom],
    [innerLeft, outerBottom],
    [innerLeft, innerBottom],
    [outerLeft, innerBottom],
    [outerLeft, innerTop],
    [innerLeft, innerTop],
  ];

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  outline.forEach(([x, y], index) => {
    const pixelX = clampX(x) * CELL_SIZE;
    const pixelY = (setup.height - clampY(y)) * CELL_SIZE;
    if (index === 0) ctx.moveTo(pixelX, pixelY);
    else ctx.lineTo(pixelX, pixelY);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawCombatIntent(
  ctx: CanvasRenderingContext2D,
  simulation: SimulationState,
  npc: NpcState,
  geometry: TileGeometry,
): void {
  if (!isNpcInCombat(simulation, npc)) return;
  const attacker = simulation.players.find((player) => player.id === npc.lastAttackerId);
  if (!attacker) return;

  const [npcX, npcY] = geometry.centre(npc.tile);

  if (npc.combatMode === 'chasing') {
    const meleeTile = nearestMeleeTile(simulation.grid, attacker.tile, npc.tile);
    if (meleeTile) drawPlannedPath(ctx, simulation, npc.tile, npc.size, [meleeTile], colors.dangerText, geometry, []);
  } else if (npc.combatMode === 'retreating') {
    drawRetreatArrow(ctx, npcX, npcY, retreatDirection(npc.tile, attacker.tile));
  }
}

function drawRetreatArrow(ctx: CanvasRenderingContext2D, fromX: number, fromY: number, direction: Tile): void {
  const length = CELL_SIZE * 1.4;
  const screenDx = direction.x;
  const screenDy = -direction.y;
  const norm = Math.hypot(screenDx, screenDy);
  const tipX = fromX + (screenDx / norm) * length;
  const tipY = fromY + (screenDy / norm) * length;
  const angle = Math.atan2(tipY - fromY, tipX - fromX);

  ctx.strokeStyle = colors.dangerText;
  ctx.fillStyle = colors.dangerText;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - 7 * Math.cos(angle - 0.45), tipY - 7 * Math.sin(angle - 0.45));
  ctx.lineTo(tipX - 7 * Math.cos(angle + 0.45), tipY - 7 * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
}

function drawPlannedPath(
  ctx: CanvasRenderingContext2D,
  simulation: SimulationState,
  from: Tile,
  size: number,
  waypoints: Tile[],
  color: string,
  { centre }: TileGeometry,
  dash: number[],
): void {
  if (waypoints.length === 0) return;
  const path = predictPath(simulation.grid, from, size, waypoints);

  const checkpoints = extractCheckpoints(from, path);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.75;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(...centre(from));
  for (const checkpoint of checkpoints) ctx.lineTo(...centre(checkpoint));
  ctx.stroke();
  ctx.setLineDash([]);

  for (const checkpoint of checkpoints.slice(0, -1)) {
    const [x, y] = centre(checkpoint);
    ctx.fillRect(x - 3, y - 3, 6, 6);
  }

  const end = path.length > 0 ? path[path.length - 1] : from;
  const [endX, endY] = centre(end);
  const reachedFinalWaypoint = sameTile(end, waypoints[waypoints.length - 1]);
  if (reachedFinalWaypoint) {
    ctx.beginPath();
    ctx.arc(endX, endY, 5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(endX - 4, endY - 4);
    ctx.lineTo(endX + 4, endY + 4);
    ctx.moveTo(endX + 4, endY - 4);
    ctx.lineTo(endX - 4, endY + 4);
    ctx.stroke();
  }
}

function drawPlayers(ctx: CanvasRenderingContext2D, view: SimulationView, { left, top }: TileGeometry): void {
  const stackedOnTile = new Map<string, number>();
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  view.simulation.players.forEach((player: PlayerState) => {
    const key = `${player.tile.x},${player.tile.y}`;
    const stackIndex = stackedOnTile.get(key) ?? 0;
    stackedOnTile.set(key, stackIndex + 1);

    const size = CELL_SIZE - 10;
    const x = left(player.tile) + 5 + stackIndex * 4;
    const y = top(player.tile) + 5 + stackIndex * 4;
    ctx.fillStyle = player.kind === 'blocker' ? BLOCKER_COLOR : REGULAR_PLAYER_COLOR;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = player.id === view.selectedPlayerId ? colors.text : colors.bg;
    ctx.lineWidth = player.id === view.selectedPlayerId ? 2 : 1;
    ctx.strokeRect(x, y, size, size);
    ctx.fillStyle = colors.bg;
    ctx.fillText(String(player.pid), x + size / 2, y + size / 2 + 1);
  });
}

function drawNpc(ctx: CanvasRenderingContext2D, simulation: SimulationState, npc: NpcState, { centre }: TileGeometry): void {
  if (isNpcDespawned(npc)) {
    const [spawnX, spawnY] = centre(npc.spawn);
    ctx.strokeStyle = colors.textFaint;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(spawnX, spawnY, CELL_SIZE * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }

  const [x, y] = centre(npc.tile);
  ctx.fillStyle = colors.accentHover;
  ctx.beginPath();
  ctx.arc(x, y, CELL_SIZE * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colors.bg;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (isNpcInCombat(simulation, npc)) {
    ctx.strokeStyle = colors.dangerText;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, CELL_SIZE * 0.46, 0, Math.PI * 2);
    ctx.stroke();
  }
}
