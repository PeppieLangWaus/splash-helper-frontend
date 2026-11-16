import type { BatchResult } from '../../simulator/batch';
import { npcFacing, playerFacing } from '../../simulator/facing';
import type { Direction, Point } from '../../simulator/facing';
import { predictPath } from '../../simulator/followStep';
import type { MoveOptions } from '../../simulator/followStep';
import { diagonalDoorHinge, diagonalDoorOpenTile, doorOpenEdge, perpendicularOrientation, rangeBounds, tileFromKey, tileKey } from '../../simulator/grid';
import type { DiagonalDoor, DiagonalSwing, DiagonalWall, Door, DoorSwing, Pillar, WallEdge } from '../../simulator/grid';
import { hasLineOfSightToFootprint } from '../../simulator/lineOfSight';
import { headingAlongPath, npcModelPoint, playerModelPoint } from '../../simulator/motion';
import { extractCheckpoints } from '../../simulator/playerPathing';
import { clicksOnTick } from '../../simulator/playerClicks';
import type { ClickTarget } from '../../simulator/playerClicks';
import { retreatDirection } from '../../simulator/retreat';
import { chaseDestination, isNpcDespawned, isStepBlockedByEntities, isNpcFrozen, isNpcInCombat, isExemptFromStuckDespawn, isNpcStunned, ticksUntilStuckDespawn } from '../../simulator/simulation';
import type { NpcState, PlayerState, SimulationSetup, SimulationState } from '../../simulator/simulation';
import { chebyshevDistance, footprint, sameTile } from '../../simulator/tile';
import type { Tile } from '../../simulator/tile';
import { colors } from '../../theme';
import type { QuarterTurns } from './camera';
import { npcColorOf } from './npcPresets';
import { drawClickMarker } from './drawClicks';
import { drawCastEffect, drawSpellIcon, SPELL_COLORS } from './drawSpells';
import { drawMapTiles } from './mapLayer';
import type { MapLayer } from './mapLayer';
import { isShownAlways, normalizeLabel } from './labels';
import type { Selectable, TileRect } from './selection';
import type { BrushLine } from './wallLine';

export const CELL_SIZE = 24;

function fillUprightText(ctx: CanvasRenderingContext2D, turns: QuarterTurns, text: string, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-turns * Math.PI) / 2);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

const ACTIVE_REGION_MARGIN = 10;
const MIN_TILE_PIXELS_FOR_GRID_LINES = 4;
const OBSTACLE_COLOR = '#5c4a38';

export interface ObstacleStyle {
  fill: string;
  previewFill: string;
  border: string;
}

export const DEFAULT_OBSTACLE_STYLE: ObstacleStyle = { fill: OBSTACLE_COLOR, previewFill: OBSTACLE_COLOR, border: '#000' };
const WALL_COLOR = '#e0b97a';
const LOW_BARRIER_COLOR = '#968a70';
const DOOR_COLOR = '#cc0000';
const HINGE_COLOR = '#fde68a';
const UNSELECTED_RANGE_ALPHA = 0.35;

const BLOCK_FLAG_COLOR = 'rgba(220, 38, 38, 0.28)';
const REGULAR_PLAYER_COLOR = '#60a5fa';
const BLOCKER_COLOR = '#f87171';

export interface WorldViewport {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface NpcOverlayVisibility {
  wanderRange: boolean;
  maxRange: boolean;
  aggressionRange: boolean;
  destination: boolean;
  despawnTimer: boolean;
  path: boolean;
  trueTile: boolean;
}

export const DEFAULT_NPC_OVERLAYS: NpcOverlayVisibility = { wanderRange: true, maxRange: true, aggressionRange: true, destination: true, despawnTimer: true, path: true, trueTile: false };

export interface SimulationView {
  simulation: SimulationState;
  setup: SimulationSetup;
  heatmap: BatchResult | null;
  showHeatmap: boolean;
  showBlockFlags: boolean;
  showPlayerPaths: boolean;
  /** Marks where each player clicks in game: red on something to interact with, yellow on the ground. */
  showPlayerClicks?: boolean;
  npcOverlays: ReadonlyArray<NpcOverlayVisibility>;
  selection: ReadonlyArray<Selectable>;
  marquee: TileRect | null;
  selectedPlayerId: number | null;
  brushPreview: BrushLine;
  brushPreviewKind: 'wall' | 'door';
  brushPreviewLow: boolean;
  doorSwing: DoorSwing;
  diagonalSwing: DiagonalSwing;
  hoverEdge: WallEdge | null;
  hoverDiagonal: DiagonalWall | null;
  pillarHoverPreview: Pillar | null;
  obstacleHoverTile: Tile | null;
  hoverTile: Tile | null;
  selectedNpcIndex: number;
  targetTile: Tile | null;
  map: MapLayer | null;
  /** Tile grid lines are drawn unless this is `false`. */
  showGridLines?: boolean;
  obstacleStyle: ObstacleStyle;
  viewport: WorldViewport;
  zoom: number;
  turns: QuarterTurns;
  /** How far through the latest tick the models have slid towards their true tiles: 0 at the tick, 1 once they have arrived. */
  progress: number;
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

function npcColorIn(view: SimulationView, npc: NpcState): string {
  return npcColorOf(view.setup.npcs[npc.index]);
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

  if (view.map) drawMapTiles(ctx, view.map, view.viewport, view.zoom, CELL_SIZE);

  if (!view.map) {
    ctx.fillStyle = colors.panelAlt;
    for (const region of regions) ctx.fillRect(region.x, region.y, region.width, region.height);
  }

  if (view.showHeatmap && view.heatmap) drawHeatmap(ctx, view.heatmap);
  if (view.showGridLines !== false) drawGridLines(ctx, view, regions);

  ctx.fillStyle = view.obstacleStyle.fill;
  for (const obstacle of setup.blockedTiles) ctx.fillRect(left(obstacle), top(obstacle), CELL_SIZE, CELL_SIZE);
  const obstacleKeys = obstacleKeysOf(view);
  for (const obstacle of setup.blockedTiles) strokeObstacleBorder(ctx, obstacle, view.obstacleStyle.border, obstacleKeys);

  if (view.showBlockFlags) {
    ctx.fillStyle = BLOCK_FLAG_COLOR;
    for (const key of simulation.grid.entityFlags) {
      const tile = tileFromKey(key);
      ctx.fillRect(left(tile), top(tile), CELL_SIZE, CELL_SIZE);
    }
  }

  for (const npc of simulation.npcs) {
    ctx.globalAlpha = npc.index === view.selectedNpcIndex ? 1 : UNSELECTED_RANGE_ALPHA;
    const overlays = view.npcOverlays[npc.index] ?? DEFAULT_NPC_OVERLAYS;
    if (overlays.aggressionRange) drawAggressionRange(ctx, npc, colors.dangerText);
    if (overlays.maxRange) drawRangeBox(ctx, npc.spawn, npc.maxRange, colors.warningText, [2, 4], 1.5);
    if (overlays.wanderRange) drawRangeBox(ctx, npc.spawn, npc.wanderRange, npcColorIn(view, npc), [6, 4], 2);
  }
  ctx.globalAlpha = 1;
  drawDiagonalWalls(ctx, setup.diagonalWalls ?? [], 1);
  drawWalls(ctx, setup.walls ?? [], 1);
  drawPillars(ctx, setup.pillars ?? [], 1);
  drawDoors(ctx, view.setup, simulation);
  drawDiagonalDoors(ctx, setup, simulation);
  drawBrushPreview(ctx, view);

  drawAttackLines(ctx, simulation, view.progress);
  for (const player of view.showPlayerPaths ? simulation.players : []) {
    const color = player.kind === 'blocker' ? BLOCKER_COLOR : REGULAR_PLAYER_COLOR;
    drawPlannedPath(ctx, simulation, player.tile, 1, player.route, color, [4, 3], { opensDoors: true });
  }
  for (const npc of simulation.npcs) {
    if (isNpcDespawned(npc)) continue;
    if (npc.destination) {
      const overlays = view.npcOverlays[npc.index] ?? DEFAULT_NPC_OVERLAYS;
      if (overlays.path) drawPlannedPath(ctx, simulation, npc.tile, npc.size, [npc.destination], colors.warningText, [], npcMoveOptions(simulation, npc));
      if (overlays.destination) drawDestinationTile(ctx, npc, npcColorIn(view, npc));
    }
    drawCombatIntent(ctx, simulation, npc, (view.npcOverlays[npc.index] ?? DEFAULT_NPC_OVERLAYS).path, view.progress);
    drawTargetLink(ctx, simulation, npc, npcColorIn(view, npc), view.progress);
  }

  if (view.targetTile) drawTargetMarker(ctx, view.targetTile);
  drawTileLabels(ctx, view);
  drawTrueTiles(ctx, view);
  for (const npc of simulation.npcs) {
    drawNpc(ctx, view, npc);
    drawNpcLabel(ctx, view, npc);
  }
  drawPlayers(ctx, view);
  drawAttackEffects(ctx, simulation, view.progress);
  if (view.showPlayerClicks) drawPlayerClicks(ctx, view);
  drawSelection(ctx, view);
  drawHoverTooltip(ctx, view);
}

const LABEL_PADDING_X = 3;
const LABEL_TILE_MARGIN = 1;

interface LabelStyle {
  fontPx: number;
  height: number;
  fitWidth: number | null;
}

const TOOLTIP_STYLE: LabelStyle = { fontPx: 11, height: 15, fitWidth: null };
const TILE_LABEL_STYLE: LabelStyle = { fontPx: 9, height: 12, fitWidth: CELL_SIZE - 2 * LABEL_TILE_MARGIN };
const NPC_LABEL_STYLE: LabelStyle = { fontPx: 8, height: 10, fitWidth: CELL_SIZE - 2 * LABEL_TILE_MARGIN };
const NPC_LABEL_OFFSET_Y = CELL_SIZE / 2 - NPC_LABEL_STYLE.height / 2 - LABEL_TILE_MARGIN;

interface PlacedLabel {
  text: string;
  anchor: Point;
  footprintTiles: Tile[];
  style: LabelStyle;
  screenOffsetY: number;
  borderColor: string | undefined;
}

function tilePlacedLabels(view: SimulationView): PlacedLabel[] {
  return (view.setup.tileLabels ?? []).map(
    (label): PlacedLabel => ({ text: label.text, anchor: label, footprintTiles: [label], style: TILE_LABEL_STYLE, screenOffsetY: 0, borderColor: label.color }),
  );
}

function npcPlacedLabel(view: SimulationView, npc: NpcState): PlacedLabel | null {
  const text = view.setup.npcs[npc.index]?.label;
  if (!text || normalizeLabel(text) === '' || isNpcDespawned(npc)) return null;
  const borderColor = view.setup.npcs[npc.index]?.labelColor;
  return { text, anchor: npcModelPoint(npc, view.progress), footprintTiles: footprint(npc.tile, npc.size), style: NPC_LABEL_STYLE, screenOffsetY: NPC_LABEL_OFFSET_Y, borderColor };
}

function playerPlacedLabel(view: SimulationView, player: PlayerState): PlacedLabel | null {
  const text = view.setup.players[player.id]?.label;
  if (!text || normalizeLabel(text) === '') return null;
  const borderColor = view.setup.players[player.id]?.labelColor;
  return { text, anchor: playerModelPoint(player, view.progress), footprintTiles: [player.tile], style: NPC_LABEL_STYLE, screenOffsetY: NPC_LABEL_OFFSET_Y, borderColor };
}

function placedLabels(view: SimulationView): PlacedLabel[] {
  const npcLabels = view.simulation.npcs.flatMap((npc) => npcPlacedLabel(view, npc) ?? []);
  const playerLabels = view.simulation.players.flatMap((player) => playerPlacedLabel(view, player) ?? []);
  return [...tilePlacedLabels(view), ...npcLabels, ...playerLabels];
}

/** Draws in screen-upright coordinates around a world point, so a rotated view never turns the text sideways. */
function inUprightFrame(ctx: CanvasRenderingContext2D, turns: QuarterTurns, x: number, y: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-turns * Math.PI) / 2);
  draw();
  ctx.restore();
}

/** The largest font up to `style.fontPx` whose text still fits `style.fitWidth` between its padding. */
function fittedFontPx(ctx: CanvasRenderingContext2D, text: string, style: LabelStyle): number {
  ctx.font = `bold ${style.fontPx}px sans-serif`;
  if (style.fitWidth === null) return style.fontPx;
  const available = style.fitWidth - 2 * LABEL_PADDING_X;
  const natural = ctx.measureText(text).width;
  return natural <= available ? style.fontPx : (style.fontPx * available) / natural;
}

function drawLabelPill(
  ctx: CanvasRenderingContext2D,
  turns: QuarterTurns,
  text: string,
  [x, y]: [number, number],
  screenOffsetY: number,
  style: LabelStyle,
  isTooltip: boolean,
  borderColor: string | undefined,
): void {
  const isMarker = text === '';
  const fontPx = fittedFontPx(ctx, text, style);
  ctx.font = `bold ${fontPx}px sans-serif`;
  const markerSide = CELL_SIZE - 2 * LABEL_TILE_MARGIN;
  const width = isMarker ? markerSide : Math.max(style.height, ctx.measureText(text).width + LABEL_PADDING_X * 2);
  const height = isMarker ? markerSide : style.height;
  inUprightFrame(ctx, turns, x, y, () => {
    ctx.fillStyle = isTooltip ? colors.panel : 'rgba(21, 17, 13, 0.82)';
    ctx.strokeStyle = borderColor ?? (isTooltip || isMarker ? colors.accentText : colors.borderStrong);
    ctx.lineWidth = isMarker ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(-width / 2, screenOffsetY - height / 2, width, height, 3);
    if (!isMarker) ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, screenOffsetY + 0.5);
  });
}

function drawLabelIfShownAlways(ctx: CanvasRenderingContext2D, turns: QuarterTurns, label: PlacedLabel): void {
  const text = normalizeLabel(label.text);
  if (isShownAlways(text)) drawLabelPill(ctx, turns, text, geometry.centre(label.anchor), label.screenOffsetY, label.style, false, label.borderColor);
}

function drawTileLabels(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  for (const label of tilePlacedLabels(view)) drawLabelIfShownAlways(ctx, view.turns, label);
}

function drawNpcLabel(ctx: CanvasRenderingContext2D, view: SimulationView, npc: NpcState): void {
  const label = npcPlacedLabel(view, npc);
  if (label) drawLabelIfShownAlways(ctx, view.turns, label);
}

function drawPlayerLabel(ctx: CanvasRenderingContext2D, view: SimulationView, player: PlayerState): void {
  const label = playerPlacedLabel(view, player);
  if (label) drawLabelIfShownAlways(ctx, view.turns, label);
}

function drawHoverTooltip(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const labels = placedLabels(view);
  const { hoverTile, turns } = view;
  if (!hoverTile) return;
  const hovered = labels.find((label) => !isShownAlways(normalizeLabel(label.text)) && label.footprintTiles.some((tile) => sameTile(tile, hoverTile)));
  if (!hovered) return;
  drawLabelPill(ctx, turns, normalizeLabel(hovered.text), geometry.centre(hoverTile), -CELL_SIZE * 0.85, TOOLTIP_STYLE, true, hovered.borderColor);
}

const SELECTION_COLOR = '#38bdf8';

function strokeTileBox(ctx: CanvasRenderingContext2D, tile: Tile, size = 1): void {
  const topLeft = { x: tile.x, y: tile.y + size - 1 };
  ctx.strokeRect(geometry.left(topLeft) + 1, geometry.top(topLeft) + 1, size * CELL_SIZE - 2, size * CELL_SIZE - 2);
}

function isSelected(view: SimulationView, kind: 'npc' | 'player', index: number): boolean {
  return view.selection.some((item) => item.kind === kind && item.index === index);
}

function drawSelection(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { simulation } = view;
  ctx.save();
  ctx.strokeStyle = SELECTION_COLOR;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([]);
  for (const item of view.selection) {
    switch (item.kind) {
      case 'npc':
      case 'player':
        break;
      case 'spawn': {
        const npc = simulation.npcs[item.index];
        if (npc) strokeTileBox(ctx, npc.spawn);
        break;
      }
      case 'obstacle':
      case 'diagonal-wall':
      case 'diagonal-door':
        strokeTileBox(ctx, item.tile);
        break;
      case 'pillar': {
        const [x, y] = pillarRect(item.pillar);
        ctx.strokeRect(x - 1, y - 1, PILLAR_SIZE + 2, PILLAR_SIZE + 2);
        break;
      }
      case 'wall':
      case 'door':
        ctx.lineWidth = 6;
        ctx.globalAlpha = 0.7;
        strokeEdgeSegment(ctx, item.edge, edgeInset(item.edge));
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2.5;
        break;
    }
  }
  if (view.marquee) {
    const { from, to } = view.marquee;
    const west = Math.min(from.x, to.x);
    const east = Math.max(from.x, to.x);
    const south = Math.min(from.y, to.y);
    const north = Math.max(from.y, to.y);
    const x = geometry.left({ x: west, y: 0 });
    const y = geometry.top({ x: 0, y: north });
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, (east - west + 1) * CELL_SIZE, (north - south + 1) * CELL_SIZE);
    ctx.strokeRect(x, y, (east - west + 1) * CELL_SIZE, (north - south + 1) * CELL_SIZE);
  }
  ctx.restore();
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

/** The game's map draws a tile as 4 x 4 pixels; walls, doors and pillars are one pixel thick. */
const MAP_PIXEL = CELL_SIZE / 4;
const MAP_PIXELS_PER_TILE = 4;
const EDGE_INSET = MAP_PIXEL / 2;
const NO_INSET: PixelPoint = { x: 0, y: 0 };

/** Walls stand inside their tile, as on the game's map, so they are drawn a little off the edge toward that tile. */
function edgeInset(edge: WallEdge): PixelPoint {
  const direction = edge.farSide ? 1 : -1;
  return edge.side === 'east' ? { x: direction * EDGE_INSET, y: 0 } : { x: 0, y: -direction * EDGE_INSET };
}

const WALL_PIXEL_STEPS = [0, 1, 2, 3];

function drawWalls(ctx: CanvasRenderingContext2D, walls: WallEdge[], alpha: number): void {
  const { left, top } = geometry;
  ctx.globalAlpha = alpha;
  for (const wall of walls) {
    const inset = edgeInset(wall);
    ctx.fillStyle = wall.low ? LOW_BARRIER_COLOR : WALL_COLOR;
    for (const step of WALL_PIXEL_STEPS) {
      if (wall.side === 'east') {
        ctx.fillRect(left(wall) + CELL_SIZE + inset.x - MAP_PIXEL / 2, top(wall) + step * MAP_PIXEL, MAP_PIXEL, MAP_PIXEL);
      } else {
        ctx.fillRect(left(wall) + step * MAP_PIXEL, top(wall) + inset.y - MAP_PIXEL / 2, MAP_PIXEL, MAP_PIXEL);
      }
    }
  }
  ctx.globalAlpha = 1;
}

const PILLAR_SIZE = MAP_PIXEL;

/** Top-left pixel of the pillar's square, flush against the two tile edges that meet at its corner. */
function pillarRect(pillar: Pillar): [number, number] {
  const isEast = pillar.corner === 'ne' || pillar.corner === 'se';
  const isSouth = pillar.corner === 'se' || pillar.corner === 'sw';
  const x = geometry.left(pillar) + (isEast ? CELL_SIZE - PILLAR_SIZE : 0);
  const y = geometry.top(pillar) + (isSouth ? CELL_SIZE - PILLAR_SIZE : 0);
  return [x, y];
}

function drawPillars(ctx: CanvasRenderingContext2D, pillars: Pillar[], alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = WALL_COLOR;
  for (const pillar of pillars) {
    const [x, y] = pillarRect(pillar);
    ctx.fillRect(x, y, PILLAR_SIZE, PILLAR_SIZE);
  }
  ctx.globalAlpha = 1;
}

function drawDiagonalWalls(ctx: CanvasRenderingContext2D, diagonalWalls: DiagonalWall[], alpha: number): void {
  const { left, top } = geometry;
  ctx.fillStyle = OBSTACLE_COLOR;
  ctx.globalAlpha = 0.4 * alpha;
  for (const wall of diagonalWalls) {
    if (!wall.low) ctx.fillRect(left(wall), top(wall), CELL_SIZE, CELL_SIZE);
  }
  ctx.globalAlpha = alpha;

  for (const wall of diagonalWalls) {
    ctx.fillStyle = wall.low ? LOW_BARRIER_COLOR : WALL_COLOR;
    for (const step of WALL_PIXEL_STEPS) {
      const rise = wall.orientation === 'slash' ? MAP_PIXELS_PER_TILE - 1 - step : step;
      ctx.fillRect(left(wall) + step * MAP_PIXEL, top(wall) + rise * MAP_PIXEL, MAP_PIXEL, MAP_PIXEL);
    }
  }
  ctx.globalAlpha = 1;
}

function cornerPixel(corner: Tile): PixelPoint {
  return { x: corner.x * CELL_SIZE, y: -corner.y * CELL_SIZE };
}

function strokeDiagonalPiece(ctx: CanvasRenderingContext2D, tile: Tile, orientation: DiagonalWall['orientation'], inset: number): void {
  const x = geometry.left(tile);
  const y = geometry.top(tile);
  ctx.beginPath();
  if (orientation === 'slash') {
    ctx.moveTo(x + inset, y + CELL_SIZE - inset);
    ctx.lineTo(x + CELL_SIZE - inset, y + inset);
  } else {
    ctx.moveTo(x + inset, y + inset);
    ctx.lineTo(x + CELL_SIZE - inset, y + CELL_SIZE - inset);
  }
  ctx.stroke();
}

function fillBlockedTile(ctx: CanvasRenderingContext2D, tile: Tile, alpha: number): void {
  ctx.fillStyle = OBSTACLE_COLOR;
  ctx.globalAlpha = 0.4 * alpha;
  ctx.fillRect(geometry.left(tile), geometry.top(tile), CELL_SIZE, CELL_SIZE);
}

const OBSTACLE_BORDER_WIDTH = 1;

function obstacleKeysOf(view: SimulationView): Set<number> {
  return new Set(view.setup.blockedTiles.map(tileKey));
}

/** Sides shared with another obstacle get half the width, so the line between two obstacles is as thick as their outer edges. */
function strokeObstacleBorder(ctx: CanvasRenderingContext2D, tile: Tile, border: string, obstacleKeys: ReadonlySet<number>): void {
  const x = geometry.left(tile);
  const y = geometry.top(tile);
  const widthToward = (neighbour: Tile) => (obstacleKeys.has(tileKey(neighbour)) ? OBSTACLE_BORDER_WIDTH / 2 : OBSTACLE_BORDER_WIDTH);
  const top = widthToward({ x: tile.x, y: tile.y + 1 });
  const bottom = widthToward({ x: tile.x, y: tile.y - 1 });
  const left = widthToward({ x: tile.x - 1, y: tile.y });
  const right = widthToward({ x: tile.x + 1, y: tile.y });
  ctx.fillStyle = border;
  ctx.fillRect(x, y, CELL_SIZE, top);
  ctx.fillRect(x, y + CELL_SIZE - bottom, CELL_SIZE, bottom);
  ctx.fillRect(x, y + top, left, CELL_SIZE - top - bottom);
  ctx.fillRect(x + CELL_SIZE - right, y + top, right, CELL_SIZE - top - bottom);
}

function drawSolidObstacle(ctx: CanvasRenderingContext2D, tile: Tile, style: ObstacleStyle, obstacleKeys: ReadonlySet<number>): void {
  ctx.fillStyle = style.previewFill;
  ctx.fillRect(geometry.left(tile), geometry.top(tile), CELL_SIZE, CELL_SIZE);
  strokeObstacleBorder(ctx, tile, style.border, obstacleKeys);
}

function oppositeCorner(tile: Tile, hinge: Tile): Tile {
  return { x: tile.x + (hinge.x === tile.x ? 1 : 0), y: tile.y + (hinge.y === tile.y ? 1 : 0) };
}

function strokeDiagonalDoor(ctx: CanvasRenderingContext2D, door: DiagonalDoor, isOpen: boolean, alpha: number): void {
  const closedTile: Tile = door;
  const openTile = diagonalDoorOpenTile(door);
  const closedOrientation = door.orientation;
  const openOrientation = perpendicularOrientation(door.orientation);
  const hinge = diagonalDoorHinge(door);
  const hingePixel = cornerPixel(hinge);
  const closedEnd = cornerPixel(oppositeCorner(closedTile, hinge));
  const openEnd = cornerPixel(oppositeCorner(openTile, hinge));

  fillBlockedTile(ctx, isOpen ? openTile : closedTile, alpha);
  ctx.lineCap = 'round';
  ctx.strokeStyle = DOOR_COLOR;

  ctx.globalAlpha = 0.6 * alpha;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([3, 4]);
  if (isOpen) strokeDiagonalPiece(ctx, closedTile, closedOrientation, 3);
  else strokeDiagonalPiece(ctx, openTile, openOrientation, 3);
  strokeArcBetween(
    ctx,
    hingePixel,
    { x: closedEnd.x - hingePixel.x, y: closedEnd.y - hingePixel.y },
    { x: openEnd.x - hingePixel.x, y: openEnd.y - hingePixel.y },
    CELL_SIZE * 0.9,
  );

  ctx.globalAlpha = alpha;
  ctx.lineWidth = 5;
  ctx.setLineDash([]);
  if (isOpen) strokeDiagonalPiece(ctx, openTile, openOrientation, 3);
  else strokeDiagonalPiece(ctx, closedTile, closedOrientation, 3);

  ctx.fillStyle = HINGE_COLOR;
  ctx.beginPath();
  ctx.arc(hingePixel.x, hingePixel.y, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
}

interface PixelPoint {
  x: number;
  y: number;
}

function strokeEdgeSegment(ctx: CanvasRenderingContext2D, edge: WallEdge, inset: PixelPoint = NO_INSET): void {
  const x = geometry.left(edge) + inset.x;
  const y = geometry.top(edge) + inset.y;
  ctx.beginPath();
  if (edge.side === 'east') {
    ctx.moveTo(x + CELL_SIZE, y);
    ctx.lineTo(x + CELL_SIZE, y + CELL_SIZE);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x + CELL_SIZE, y);
  }
  ctx.stroke();
}

function hingePoint(door: WallEdge & DoorSwing): PixelPoint {
  const x = geometry.left(door);
  const y = geometry.top(door);
  const atEnd = Boolean(door.hingeAtEnd);
  return door.side === 'east'
    ? { x: x + CELL_SIZE, y: atEnd ? y : y + CELL_SIZE }
    : { x: atEnd ? x + CELL_SIZE : x, y };
}

function directionAlong(door: WallEdge & DoorSwing): PixelPoint {
  const atEnd = Boolean(door.hingeAtEnd);
  return door.side === 'east' ? { x: 0, y: atEnd ? 1 : -1 } : { x: atEnd ? -1 : 1, y: 0 };
}

function directionOpen(door: WallEdge & DoorSwing): PixelPoint {
  const high = Boolean(door.swingsHigh);
  return door.side === 'east' ? { x: high ? 1 : -1, y: 0 } : { x: 0, y: high ? -1 : 1 };
}

function strokeArcBetween(ctx: CanvasRenderingContext2D, hinge: PixelPoint, from: PixelPoint, to: PixelPoint, radius: number): void {
  const startAngle = Math.atan2(from.y, from.x);
  const endAngle = Math.atan2(to.y, to.x);
  const turn = Math.sign(Math.sin(endAngle - startAngle));
  const toLength = Math.hypot(to.x, to.y);
  const unitTo = { x: to.x / toLength, y: to.y / toLength };
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, radius, startAngle, endAngle, turn < 0);
  ctx.stroke();

  const tip = { x: hinge.x + unitTo.x * radius, y: hinge.y + unitTo.y * radius };
  const travel = { x: -turn * unitTo.y, y: turn * unitTo.x };
  const head = 5;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(tip.x - travel.x * head + unitTo.x * head * 0.6, tip.y - travel.y * head + unitTo.y * head * 0.6);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(tip.x - travel.x * head - unitTo.x * head * 0.6, tip.y - travel.y * head - unitTo.y * head * 0.6);
  ctx.stroke();
}

function strokeSwingArc(ctx: CanvasRenderingContext2D, door: WallEdge & DoorSwing): void {
  strokeArcBetween(ctx, hingePoint(door), directionAlong(door), directionOpen(door), CELL_SIZE * 0.8);
}

function strokeDoorEdge(ctx: CanvasRenderingContext2D, door: Door, isOpen: boolean, alpha: number): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = DOOR_COLOR;

  ctx.globalAlpha = 0.6 * alpha;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([3, 4]);
  const closedInset = edgeInset(door);
  strokeEdgeSegment(ctx, isOpen ? door : doorOpenEdge(door), isOpen ? closedInset : NO_INSET);
  strokeSwingArc(ctx, door);

  ctx.globalAlpha = alpha;
  ctx.lineWidth = MAP_PIXEL;
  ctx.lineCap = 'butt';
  ctx.setLineDash([]);
  strokeEdgeSegment(ctx, isOpen ? doorOpenEdge(door) : door, isOpen ? NO_INSET : closedInset);

  const hinge = hingePoint(door);
  ctx.fillStyle = HINGE_COLOR;
  ctx.beginPath();
  ctx.arc(hinge.x, hinge.y, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
}

function drawDiagonalDoors(ctx: CanvasRenderingContext2D, setup: SimulationSetup, simulation: SimulationState): void {
  for (const door of setup.diagonalDoors ?? []) {
    strokeDiagonalDoor(ctx, door, simulation.grid.diagonalDoors.get(tileKey(door)) ?? door.open, 1);
  }
}

function drawDoors(ctx: CanvasRenderingContext2D, setup: SimulationSetup, simulation: SimulationState): void {
  for (const door of setup.doors ?? []) {
    const openStates = door.side === 'east' ? simulation.grid.doorsEast : simulation.grid.doorsNorth;
    strokeDoorEdge(ctx, door, openStates.get(tileKey(door)) ?? door.open, 1);
  }
}

function drawBrushPreview(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { edges, diagonals } = view.brushPreview;
  const isHovering = edges.length === 0 && diagonals.length === 0;
  const previewEdges = isHovering && view.hoverEdge ? [view.hoverEdge] : edges;
  const previewDiagonals = isHovering && view.hoverDiagonal ? [view.hoverDiagonal] : diagonals;
  if (view.brushPreviewKind === 'door') {
    for (const edge of previewEdges) strokeDoorEdge(ctx, { ...edge, open: false, ...view.doorSwing }, false, 0.7);
    for (const diagonal of previewDiagonals) strokeDiagonalDoor(ctx, { ...diagonal, open: false, swing: view.diagonalSwing }, false, 0.7);
  } else if (previewEdges.length > 0 || previewDiagonals.length > 0) {
    const low = view.brushPreviewLow;
    drawWalls(ctx, previewEdges.map((edge) => ({ ...edge, low })), 0.55);
    drawDiagonalWalls(ctx, previewDiagonals.map((diagonal) => ({ ...diagonal, low })), 0.55);
  }
  if (view.pillarHoverPreview) drawPillars(ctx, [view.pillarHoverPreview], 0.55);
  if (view.obstacleHoverTile) {
    if (view.map) {
      drawSolidObstacle(ctx, view.obstacleHoverTile, view.obstacleStyle, obstacleKeysOf(view));
    } else {
      fillBlockedTile(ctx, view.obstacleHoverTile, 0.55);
      strokeObstacleBorder(ctx, view.obstacleHoverTile, view.obstacleStyle.border, obstacleKeysOf(view));
    }
  }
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

function drawAttackLines(ctx: CanvasRenderingContext2D, simulation: SimulationState, progress: number): void {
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
    ctx.moveTo(...centre(playerModelPoint(player, progress)));
    ctx.lineTo(...centre(npcModelPoint(npc, progress)));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function drawAttackEffects(ctx: CanvasRenderingContext2D, simulation: SimulationState, progress: number): void {
  const { centre } = geometry;
  for (const player of simulation.players) {
    const npc = player.lastAttack ? simulation.npcs[player.lastAttack.npcIndex] : undefined;
    if (!player.lastAttack || !npc || isNpcDespawned(npc) || player.lastAttackTick === null) continue;
    drawCastEffect(ctx, {
      kind: player.lastAttack.kind,
      from: centre(playerModelPoint(player, progress)),
      to: centre(npcModelPoint(npc, progress)),
      ticksSinceLanding: simulation.tick - player.lastAttackTick + progress,
      cell: CELL_SIZE * CAST_EFFECT_SCALE,
    });
  }
}

function clickPoint(simulation: SimulationState, target: ClickTarget): [number, number] | null {
  const { centre, left, top } = geometry;
  if (target.kind === 'tile' || target.kind === 'diagonal-door') return centre(target.tile);
  if (target.kind === 'npc') {
    const npc = simulation.npcs[target.npcIndex];
    return npc && !isNpcDespawned(npc) ? centre(npcModelPoint(npc, 0)) : null;
  }
  const { door } = target;
  const inset = edgeInset(door);
  return door.side === 'east' ? [left(door) + CELL_SIZE + inset.x, top(door) + CELL_SIZE / 2] : [left(door) + CELL_SIZE / 2, top(door) + inset.y];
}

function drawPlayerClicks(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  for (const click of clicksOnTick(view.simulation.players, view.simulation.tick)) {
    const point = clickPoint(view.simulation, click.target);
    if (!point) continue;
    inUprightFrame(ctx, view.turns, point[0], point[1], () => drawClickMarker(ctx, click.color, [0, 0], view.progress));
  }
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

function npcMoveOptions(simulation: SimulationState, npc: NpcState): MoveOptions {
  return { isOccupied: (to, from) => isStepBlockedByEntities(simulation.grid, from, to, npc.size) };
}

function drawCombatIntent(ctx: CanvasRenderingContext2D, simulation: SimulationState, npc: NpcState, showChasePath: boolean, progress: number): void {
  if (!isNpcInCombat(simulation, npc)) return;
  const attacker = simulation.players.find((player) => player.id === npc.lastAttackerId);
  if (!attacker) return;

  const [npcX, npcY] = geometry.centre(npcModelPoint(npc, progress));

  if (npc.combatMode === 'chasing') {
    const bounds = rangeBounds(npc.spawn, npc.aggressionRange, npc.size);
    const destination = chaseDestination(npc, attacker.tile);
    if (destination && showChasePath) drawPlannedPath(ctx, simulation, npc.tile, npc.size, [destination], colors.dangerText, [], { ...npcMoveOptions(simulation, npc), bounds });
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
  options: MoveOptions = {},
): void {
  const { centre } = geometry;
  if (waypoints.length === 0) return;
  const path = predictPath(simulation.grid, from, size, waypoints, options);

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

function drawTargetLink(ctx: CanvasRenderingContext2D, simulation: SimulationState, npc: NpcState, color: string, progress: number): void {
  const target = simulation.players.find((player) => player.id === npc.targetPlayerId);
  if (!target) return;
  const [fromX, fromY] = geometry.centre(npcModelPoint(npc, progress));
  const [toX, toY] = geometry.centre(playerModelPoint(target, progress));
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 5]);
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

function drawDestinationTile(ctx: CanvasRenderingContext2D, npc: NpcState, color: string): void {
  if (!npc.destination) return;
  const x = geometry.left(npc.destination);
  const y = geometry.top({ x: 0, y: npc.destination.y + npc.size - 1 });
  const side = npc.size * CELL_SIZE;
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, side, side);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, side - 2, side - 2);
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

function drawPlayerTrails(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  ctx.strokeStyle = REGULAR_PLAYER_COLOR;
  ctx.fillStyle = REGULAR_PLAYER_COLOR;
  ctx.lineWidth = 2;
  ctx.setLineDash([3, 3]);
  for (const player of view.simulation.players) {
    const { tilesThisTick } = player;
    if (tilesThisTick.length < 2) continue;
    ctx.beginPath();
    tilesThisTick.forEach((tile, index) => {
      const [x, y] = geometry.centre(tile);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const player of view.simulation.players) {
    for (const tile of player.tilesThisTick.slice(0, -1)) {
      const [x, y] = geometry.centre(tile);
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayers(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  const { left, top } = geometry;
  drawPlayerTrails(ctx, view);
  const stackedOnTile = new Map<string, number>();
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stackIndexOf = new Map<PlayerState, number>();
  for (const player of view.simulation.players) {
    const key = `${player.tile.x},${player.tile.y}`;
    const stackIndex = stackedOnTile.get(key) ?? 0;
    stackedOnTile.set(key, stackIndex + 1);
    stackIndexOf.set(player, stackIndex);
  }

  const highestPidFirst = [...view.simulation.players].sort((a, b) => b.pid - a.pid);
  highestPidFirst.forEach((player) => {
    const stackIndex = stackIndexOf.get(player) ?? 0;
    const size = CELL_SIZE - 10;
    const model = playerModelPoint(player, view.progress);
    const x = left(model) + 5 + stackIndex * 4;
    const y = top(model) + 5 + stackIndex * 4;
    ctx.fillStyle = player.kind === 'blocker' ? BLOCKER_COLOR : REGULAR_PLAYER_COLOR;
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = colors.bg;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, size, size);
    if (player.id === view.selectedPlayerId || isSelected(view, 'player', player.id)) {
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, CELL_SIZE * 0.52, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = colors.bg;
    fillUprightText(ctx, view.turns, String(player.pid), x + size / 2, y + size / 2 + 1);
    const walkingHeading = view.progress < 1 ? headingAlongPath(player.tilesThisTick, view.progress) : null;
    drawFacingArrow(ctx, x + size / 2, y + size / 2, walkingHeading ?? playerFacing(view.simulation, player), size / 2 + 5);
    drawPlayerLabel(ctx, view, player);
  });
}

const FROZEN_RING_COLOR = '#7dd3fc';
const FROZEN_ICON_RADIUS = 10;
const FROZEN_ICON_CLEARANCE = 8;
const CAST_EFFECT_SCALE = 0.65;
const TRUE_TILE_COLOR = '#22d3ee';

function drawTrueTile(ctx: CanvasRenderingContext2D, tile: Tile): void {
  const x = geometry.left(tile);
  const y = geometry.top(tile);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = TRUE_TILE_COLOR;
  ctx.fillRect(x, y, CELL_SIZE, CELL_SIZE);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = TRUE_TILE_COLOR;
  ctx.lineWidth = 2;
  ctx.setLineDash([]);
  ctx.strokeRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
}

function drawTrueTiles(ctx: CanvasRenderingContext2D, view: SimulationView): void {
  for (const npc of view.simulation.npcs) {
    if (isNpcDespawned(npc) || !(view.npcOverlays[npc.index] ?? DEFAULT_NPC_OVERLAYS).trueTile) continue;
    drawTrueTile(ctx, npc.tile);
  }
  for (const player of view.simulation.players) {
    if (view.setup.players[player.id]?.showTrueTile) drawTrueTile(ctx, player.tile);
  }
}

const NPC_RADIUS = CELL_SIZE * 0.38;

const FACING_ARROW_LENGTH = 6;
const FACING_ARROW_HALF_WIDTH = 3.5;

/** A small arrow on the edge of a creature at (x, y), pointing the way it faces. */
function drawFacingArrow(ctx: CanvasRenderingContext2D, x: number, y: number, facing: Direction, innerRadius: number): void {
  const angle = Math.atan2(-facing.dy, facing.dx);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(innerRadius + FACING_ARROW_LENGTH, 0);
  ctx.lineTo(innerRadius, -FACING_ARROW_HALF_WIDTH);
  ctx.lineTo(innerRadius, FACING_ARROW_HALF_WIDTH);
  ctx.closePath();
  ctx.fillStyle = colors.text;
  ctx.strokeStyle = colors.bg;
  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const NPC_NUMBER_OFFSET = CELL_SIZE * 0.4;

/** The NPC's number, just outside the top-right of its circle as the screen shows it, outlined so it reads on any background. */
function drawNpcNumber(ctx: CanvasRenderingContext2D, turns: QuarterTurns, index: number, x: number, y: number): void {
  inUprightFrame(ctx, turns, x, y, () => {
    ctx.font = '8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colors.bg;
    ctx.strokeText(String(index), NPC_NUMBER_OFFSET, -NPC_NUMBER_OFFSET);
    ctx.fillStyle = colors.text;
    ctx.fillText(String(index), NPC_NUMBER_OFFSET, -NPC_NUMBER_OFFSET);
  });
}

function drawNpc(ctx: CanvasRenderingContext2D, view: SimulationView, npc: NpcState): void {
  const { simulation, turns } = view;
  const { centre } = geometry;
  const color = npcColorIn(view, npc);
  const overlays = view.npcOverlays[npc.index] ?? DEFAULT_NPC_OVERLAYS;
  const isChosen = (simulation.npcs.length > 1 && npc.index === view.selectedNpcIndex) || isSelected(view, 'npc', npc.index);

  const [spawnX, spawnY] = centre(npc.spawn);
  if (!sameTile(npc.spawn, npc.tile) || isNpcDespawned(npc)) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(isNpcDespawned(npc) ? [3, 3] : []);
    ctx.beginPath();
    if (isNpcDespawned(npc)) {
      ctx.arc(spawnX, spawnY, CELL_SIZE * 0.38, 0, Math.PI * 2);
    } else {
      const reach = CELL_SIZE * 0.3;
      ctx.moveTo(spawnX, spawnY - reach);
      ctx.lineTo(spawnX + reach, spawnY);
      ctx.lineTo(spawnX, spawnY + reach);
      ctx.lineTo(spawnX - reach, spawnY);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isNpcDespawned(npc)) return;

  const [x, y] = centre(npcModelPoint(npc, view.progress));
  const grow = ((npc.size - 1) * CELL_SIZE) / 2;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, NPC_RADIUS + grow, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colors.bg;
  ctx.lineWidth = 1;
  ctx.stroke();

  const [nextStep] = npc.destination ? predictPath(simulation.grid, npc.tile, npc.size, [npc.destination], npcMoveOptions(simulation, npc)) : [];
  drawFacingArrow(ctx, x, y, npcFacing(simulation, npc, nextStep), CELL_SIZE * 0.56 + grow);

  if (simulation.npcs.length > 1) drawNpcNumber(ctx, turns, npc.index, x, y);

  if (isNpcInCombat(simulation, npc)) {
    ctx.strokeStyle = colors.dangerText;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, CELL_SIZE * 0.43 + grow, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isNpcStunned(simulation, npc)) {
    ctx.strokeStyle = colors.accentText;
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(x, y, CELL_SIZE * 0.56 + grow, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (isChosen) {
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, NPC_RADIUS + grow, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (isNpcFrozen(simulation, npc)) {
    ctx.strokeStyle = npc.frozenBy ? SPELL_COLORS[npc.frozenBy] : FROZEN_RING_COLOR;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, CELL_SIZE * 0.58 + grow, 0, Math.PI * 2);
    ctx.stroke();
    if (npc.frozenBy) {
      const corner = (NPC_RADIUS + grow) * 0.95;
      const spell = npc.frozenBy;
      inUprightFrame(ctx, turns, x, y, () => drawSpellIcon(ctx, spell, [-corner, -corner], FROZEN_ICON_RADIUS));
    }
  }
  if (overlays.despawnTimer && !isExemptFromStuckDespawn(npc)) {
    const clearsFrozenIcon = isNpcFrozen(simulation, npc) && npc.frozenBy ? FROZEN_ICON_CLEARANCE : 0;
    drawDespawnCountdownBadge(ctx, turns, ticksUntilStuckDespawn(simulation, npc), x, y - CELL_SIZE * 0.75 - grow - clearsFrozenIcon);
  }
}

function drawDespawnCountdownBadge(ctx: CanvasRenderingContext2D, turns: QuarterTurns, ticksUntilDespawn: number, x: number, y: number): void {
  const label = String(ticksUntilDespawn);
  ctx.font = 'bold 10px sans-serif';
  const width = ctx.measureText(label).width + 8;
  ctx.fillStyle = colors.dangerText;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 7, width, 14, 4);
  ctx.fill();
  ctx.fillStyle = colors.bg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fillUprightText(ctx, turns, label, x, y + 0.5);
}
