import type { BatchResult } from '../../simulator/batch';
import { nearestMeleeTile } from '../../simulator/combat';
import { predictPath } from '../../simulator/followStep';
import { tileFromKey } from '../../simulator/grid';
import type { WallEdge } from '../../simulator/grid';
import { hasLineOfSightToFootprint } from '../../simulator/lineOfSight';
import { extractCheckpoints } from '../../simulator/playerPathing';
import { retreatDirection } from '../../simulator/retreat';
import { isNpcDespawned, isNpcInCombat } from '../../simulator/simulation';
import type { NpcState, SimulationSetup, SimulationState } from '../../simulator/simulation';
import { chebyshevDistance, sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { colors } from '../../theme';

export const CELL_SIZE = 24;

const ACTIVE_REGION_MARGIN = 10;
const MIN_TILE_PIXELS_FOR_GRID_LINES = 4;
const OBSTACLE_COLOR = '#5c4a38';
const WALL_COLOR = '#e0b97a';
const BLOCK_FLAG_COLOR = 'rgba(220, 38, 38, 0.28)';
const REGULAR_PLAYER_COLOR = '#60a5fa';
const BLOCKER_COLOR = '#f87171';

export interface WorldViewport {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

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
  wallPreview: WallEdge[];
  targetTile: Tile | null;
  viewport: WorldViewport;
  zoom: number;
}

interface TileGeometry {
  left: (tile: Tile) => number;
  top: (tile: Tile) => number;
  centre: (tile: Tile) => [number, number];
}

const geometry: TileGeometry = {
  left: (tile) => tile.x * CELL_SIZE,
  top: (tile) => -(tile.y + 1) * CELL_SIZE,
  centre: (tile) => [tile.x * CELL_SIZE + CELL_SIZE / 2, -(tile.y + 1) * CELL_SIZE + CELL_SIZE / 2],
};

interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function activeRegions(simulation: SimulationState): PixelRect[] {
  return simulation.npcs.map((npc) => {
    const reach = npc.aggressionRange + ACTIVE_REGION_MARGIN;
    return {
      x: (npc.spawn.x - reach) * CELL_SIZE,
      y: geometry.top({ x: 0, y: npc.spawn.y + reach }),
      width: (reach * 2 + npc.size) * CELL_SIZE,
      height: (reach * 2 + npc.size) * CELL_SIZE,
    };
  });
}

export function drawSimulation(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { simulation, setup } = view;
  const { left, top } = geometry;
  const regions = activeRegions(simulation);

  ctx.fillStyle = colors.panelAlt;
  for (const region of regions) ctx.fillRect(region.x, region.y, region.width, region.height);

  if (view.showHeatmap && view.heatmap) drawHeatmap(ctx, view.heatmap);
  drawGridLines(ctx, view, regions);

  ctx.fillStyle = OBSTACLE_COLOR;
  for (const obstacle of setup.blockedTiles) ctx.fillRect(left(obstacle), top(obstacle), CELL_SIZE, CELL_SIZE);

  if (view.showBlockFlags) {
    ctx.fillStyle = BLOCK_FLAG_COLOR;
    for (const key of simulation.grid.entityFlags) {
      const tile = tileFromKey(key);
      ctx.fillRect(left(tile), top(tile), CELL_SIZE, CELL_SIZE);
    }
  }

  for (const npc of simulation.npcs) {
    if (view.showAggressionRange) drawAggressionRange(ctx, npc, colors.dangerText);
    if (view.showMaxRange) drawRangeBox(ctx, npc.spawn, npc.maxRange, colors.warningText, [2, 4], 1.5);
    if (view.showWanderRange) drawRangeBox(ctx, npc.spawn, npc.wanderRange, colors.accentText, [6, 4], 2);
  }
  drawWalls(ctx, setup.walls ?? [], 1);
  drawWalls(ctx, view.wallPreview, 0.55);

  drawAttackLines(ctx, simulation);
  for (const player of simulation.players) {
    const color = player.kind === 'blocker' ? BLOCKER_COLOR : REGULAR_PLAYER_COLOR;
    drawPlannedPath(ctx, simulation, player.tile, 1, player.route, color, [4, 3]);
  }
  for (const npc of simulation.npcs) {
    if (isNpcDespawned(npc)) continue;
    if (npc.destination) {
      drawPlannedPath(ctx, simulation, npc.tile, npc.size, [npc.destination], colors.warningText, []);
    }
    drawCombatIntent(ctx, simulation, npc);
  }

  if (view.targetTile) drawTargetMarker(ctx, view.targetTile);
  drawPlayers(ctx, view);
  for (const npc of simulation.npcs) drawNpc(ctx, simulation, npc);
}

function strokeGridLines(ctx: CanvasRenderingContext2D, viewport: WorldViewport): void {
  const firstColumn = Math.floor(viewport.left / CELL_SIZE);
  const lastColumn = Math.ceil(viewport.right / CELL_SIZE);
  const firstRow = Math.floor(viewport.top / CELL_SIZE);
  const lastRow = Math.ceil(viewport.bottom / CELL_SIZE);
  ctx.beginPath();
  for (let column = firstColumn; column <= lastColumn; column++) {
    ctx.moveTo(column * CELL_SIZE, viewport.top);
    ctx.lineTo(column * CELL_SIZE, viewport.bottom);
  }
  for (let row = firstRow; row <= lastRow; row++) {
    ctx.moveTo(viewport.left, row * CELL_SIZE);
    ctx.lineTo(viewport.right, row * CELL_SIZE);
  }
  ctx.stroke();
}

function drawGridLines(ctx: CanvasRenderingContext2D, view: SimulationView, regions: PixelRect[]): void {
  if (view.zoom * CELL_SIZE < MIN_TILE_PIXELS_FOR_GRID_LINES) return;
  ctx.lineWidth = 1 / view.zoom;
  ctx.strokeStyle = colors.border;
  ctx.globalAlpha = 0.35;
  strokeGridLines(ctx, view.viewport);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.beginPath();
  for (const region of regions) ctx.rect(region.x, region.y, region.width, region.height);
  ctx.clip();
  strokeGridLines(ctx, view.viewport);
  ctx.restore();
}

function drawHeatmap(ctx: CanvasRenderingContext2D, heatmap: BatchResult): void {
  const { left, top } = geometry;
  const maxVisits = Math.max(1, ...heatmap.visits.values());
  ctx.fillStyle = colors.accentText;
  for (const [key, visits] of heatmap.visits) {
    ctx.globalAlpha = 0.15 + 0.75 * Math.sqrt(visits / maxVisits);
    const tile = tileFromKey(key);
    ctx.fillRect(left(tile), top(tile), CELL_SIZE, CELL_SIZE);
  }
  ctx.globalAlpha = 1;
}

function drawWalls(ctx: CanvasRenderingContext2D, walls: WallEdge[], alpha: number): void {
  const { left, top } = geometry;
  ctx.strokeStyle = WALL_COLOR;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const wall of walls) {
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
  ctx.globalAlpha = 1;
}

function drawRangeBox(
  ctx: CanvasRenderingContext2D,
  spawn: Tile,
  range: number,
  color: string,
  dash: number[],
  lineWidth: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.setLineDash(dash);
  ctx.strokeRect(
    (spawn.x - range) * CELL_SIZE + 1,
    geometry.top({ x: 0, y: spawn.y + range }) + 1,
    (range * 2 + 1) * CELL_SIZE - 2,
    (range * 2 + 1) * CELL_SIZE - 2,
  );
  ctx.setLineDash([]);
}

function drawAttackLines(ctx: CanvasRenderingContext2D, simulation: SimulationState): void {
  const { centre } = geometry;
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

function drawAggressionRange(ctx: CanvasRenderingContext2D, npc: NpcState, color: string): void {
  const { spawn, maxRange, aggressionRange } = npc;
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
    const pixelX = x * CELL_SIZE;
    const pixelY = -y * CELL_SIZE;
    if (index === 0) ctx.moveTo(pixelX, pixelY);
    else ctx.lineTo(pixelX, pixelY);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawCombatIntent(ctx: CanvasRenderingContext2D, simulation: SimulationState, npc: NpcState): void {
  if (!isNpcInCombat(simulation, npc)) return;
  const attacker = simulation.players.find((player) => player.id === npc.lastAttackerId);
  if (!attacker) return;

  const [npcX, npcY] = geometry.centre(npc.tile);

  if (npc.combatMode === 'chasing') {
    const meleeTile = nearestMeleeTile(simulation.grid, attacker.tile, npc.tile);
    if (meleeTile) drawPlannedPath(ctx, simulation, npc.tile, npc.size, [meleeTile], colors.dangerText, []);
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
  dash: number[],
): void {
  const { centre } = geometry;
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

function drawTargetMarker(ctx: CanvasRenderingContext2D, tile: Tile): void {
  const [x, y] = geometry.centre(tile);
  const radius = CELL_SIZE * 0.42;
  ctx.strokeStyle = colors.successText;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.moveTo(x - radius - 3, y);
  ctx.lineTo(x + radius + 3, y);
  ctx.moveTo(x, y - radius - 3);
  ctx.lineTo(x, y + radius + 3);
  ctx.stroke();
}

function drawPlayers(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { left, top } = geometry;
  const stackedOnTile = new Map<string, number>();
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  view.simulation.players.forEach((player) => {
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

function drawNpc(ctx: CanvasRenderingContext2D, simulation: SimulationState, npc: NpcState): void {
  const { centre } = geometry;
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
