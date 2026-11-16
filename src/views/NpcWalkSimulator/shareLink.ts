import { MAX_ACTION_TICK, MAX_ACTIONS_PER_PLAYER, findNpcSequenceError, findSequenceError } from '../../simulator/actionSequence';
import type { NpcAction, PlayerAction } from '../../simulator/actionSequence';
import { DEFAULT_DIAGONAL_SWING } from '../../simulator/grid';
import type { DiagonalDoor, DiagonalSwing, DiagonalWall, Door, DoorRef, Pillar, TileCorner, WallEdge, WallSide } from '../../simulator/grid';
import {
  DEFAULT_WALK_RULES,
  KNIGHT_RESPAWN_TICKS,
  MAX_NPCS,
  SPLASH_ATTACK_INTERVAL_TICKS,
  SPLASH_ATTACK_RANGE,
} from '../../simulator/rules';
import type { BindingSpell, WalkRules } from '../../simulator/rules';
import { resolveNpcRanges } from '../../simulator/simulation';
import type { NpcSetup, PlayerSetup, SimulationSetup, TileLabel } from '../../simulator/simulation';
import type { Tile } from '../../simulator/tile';
import { FIT_GUIDE_VIEW, MAX_FOLLOW_RADIUS, MIN_FOLLOW_RADIUS } from './guideView';
import type { GuideView } from './guideView';
import { DEFAULT_NPC_OVERLAYS } from './drawSimulation';
import type { NpcOverlayVisibility } from './drawSimulation';
import { HIDDEN_SCENE_DISPLAY } from './displaySettings';
import type { SceneDisplay } from './displaySettings';
import { hexToRgbNumber, rgbNumberToHex } from './labelColors';
import { MAX_TILE_LABELS, normalizeLabel } from './labels';
import { MAX_STEPS, MAX_STEP_TEXT_LENGTH, MAX_STEP_TICK, sortedSteps } from './sceneSteps';
import type { SceneStep } from './sceneSteps';

export const SHARE_QUERY_PARAM = 's';
export const SCENE_QUERY_PARAM = 'scene';
export const MAX_RECOMMENDED_SHARE_LENGTH = 6000;

const FORMAT_VERSION = 1;
const MAX_COORDINATE = 30_000;
const MAX_ITEMS = 20_000;
const BINARY_FORMAT_MARKER = 2;
const MAX_RANGE = 50;
const MAX_TICKS = 1_000_000;
const MAX_SEED = 0xffffffff;
const FOLLOW_VIEW_MODE = 1;
const STATIC_VIEW_MODE = 2;
const FIT_VIEW_MODE = 0;
const MAX_RGB = 0xffffff;
const BLOCK_FLAGS_BIT = 1;
const PLAYER_PATHS_BIT = 2;
const MAP_HIDDEN_BIT = 4;
const MAX_DISPLAY_FLAGS = BLOCK_FLAGS_BIT + PLAYER_PATHS_BIT + MAP_HIDDEN_BIT;

export interface SharedState {
  setup: SimulationSetup;
  seed: number;
  targetTile: Tile | null;
  steps?: SceneStep[];
  guideView?: GuideView;
  display?: SceneDisplay;
}

type TileTuple = [number, number];
type WallTuple = [number, number, number];
type NpcTuple = [number, number, number, number, number, number, number, number];
type PlayerTuple = [number, number, 0 | 1, number, 0 | 1];
type DiagonalTuple = [number, number, number];
type DoorTuple = [number, number, 0 | 1, 0 | 1];
type DoorSwingTuple = [x: number, y: number, side: 0 | 1, flags: 1 | 2 | 3];
type DiagonalSwingTuple = [x: number, y: number, orientation: 0 | 1, code: 1 | 2 | 3];
type NpcTargetTuple = [npcIndex: number, playerIndex: number];
type PillarTuple = [x: number, y: number, corner: 0 | 1 | 2 | 3];
type StepTuple = [tick: number, text: string];
type StepViewTuple = [stepIndex: number, ...view: GuideViewTuple | [mode: typeof FIT_VIEW_MODE]];
type TileLabelTuple = [x: number, y: number, text: string];
type NpcLabelTuple = [npcIndex: number, text: string];
type NpcColorTuple = [npcIndex: number, rgb: number];
type PlayerLabelTuples = { labels: Array<[playerIndex: number, text: string]>; colors: Array<[playerIndex: number, rgb: number]> };
type LabelColorTuples = { tiles: Array<[x: number, y: number, rgb: number]>; npcs: Array<[npcIndex: number, rgb: number]> };
type DisplayTuple = [flags: number, ...overlayMasks: number[]];
type GuideViewTuple =
  | [mode: typeof FOLLOW_VIEW_MODE, radius: number, playerIndex: number]
  | [mode: typeof STATIC_VIEW_MODE, minX: number, maxX: number, minY: number, maxY: number];
type ActionTuple =
  | [playerIndex: number, tick: number, kind: 0 | 3 | 4 | 5 | 6, npcIndex: number]
  | [playerIndex: number, tick: number, kind: 1 | 2, x: number, y: number]
  | [playerIndex: number, tick: number, kind: 7 | 8, x: number, y: number, side: 0 | 1]
  | [playerIndex: number, tick: number, kind: 9 | 10, x: number, y: number];

interface Payload {
  v: number;
  n: NpcTuple[];
  o: TileTuple[];
  w: WallTuple[];
  d?: DiagonalTuple[];
  g?: DoorTuple[];
  j?: DoorTuple[];
  p: PlayerTuple[];
  a?: ActionTuple[];
  m?: number[];
  z?: number[];
  h?: DoorSwingTuple[];
  k?: DiagonalSwingTuple[];
  q?: NpcTargetTuple[];
  i?: PillarTuple[];
  e?: StepTuple[];
  V?: StepViewTuple[];
  E?: PlacedItem[];
  l?: TileLabelTuple[];
  f?: NpcLabelTuple[];
  c?: GuideViewTuple | [mode: typeof FIT_VIEW_MODE];
  u?: LabelColorTuples;
  x?: DisplayTuple;
  b?: NpcColorTuple[];
  y?: PlayerLabelTuples;
  r: Partial<WalkRules>;
  t: TileTuple | null;
  s: number;
}

const DIAGONAL_SWING_ORDER: readonly DiagonalSwing[] = ['down', 'up', 'left', 'right'];
const PILLAR_CORNER_ORDER: readonly TileCorner[] = ['ne', 'nw', 'se', 'sw'];
const BINDING_SPELL_ORDER: readonly BindingSpell[] = ['bind', 'snare', 'entangle'];
const FIRST_BINDING_KIND = 4;

const OVERLAY_ORDER = Object.keys(DEFAULT_NPC_OVERLAYS) as Array<keyof NpcOverlayVisibility>;
const MAX_OVERLAY_MASK = 2 ** OVERLAY_ORDER.length - 1;

const RULE_KEYS = Object.keys(DEFAULT_WALK_RULES) as Array<keyof WalkRules>;

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isCoordinate(value: unknown): value is number {
  return isIntegerInRange(value, -MAX_COORDINATE, MAX_COORDINATE);
}

function isTuple(value: unknown, length: number): value is unknown[] {
  return Array.isArray(value) && value.length === length;
}

function isBit(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1;
}

function rulesOverrides(rules: WalkRules): Partial<WalkRules> {
  const overrides: Partial<WalkRules> = {};
  for (const key of RULE_KEYS) {
    if (rules[key] !== DEFAULT_WALK_RULES[key]) Object.assign(overrides, { [key]: rules[key] });
  }
  return overrides;
}

function toBase64Url(bytes: number[]): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): Uint8Array {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function zigzag(value: number): number {
  return value >= 0 ? value * 2 : -value * 2 - 1;
}

function unzigzag(value: number): number {
  return value % 2 === 0 ? value / 2 : -(value + 1) / 2;
}

class ByteWriter {
  readonly bytes: number[] = [];

  unsigned(value: number) {
    let rest = value;
    while (rest >= 0x80) {
      this.bytes.push((rest % 0x80) + 0x80);
      rest = Math.floor(rest / 0x80);
    }
    this.bytes.push(rest);
  }

  signed(value: number) {
    this.unsigned(zigzag(value));
  }

  text(value: string) {
    const encoded = new TextEncoder().encode(value);
    this.unsigned(encoded.length);
    this.bytes.push(...encoded);
  }
}

class ByteReader {
  private readonly bytes: Uint8Array;
  private position = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  get isAtEnd(): boolean {
    return this.position === this.bytes.length;
  }

  unsigned(): number {
    let value = 0;
    let scale = 1;
    for (let byteCount = 0; byteCount < 6; byteCount++) {
      if (this.position >= this.bytes.length) throw new RangeError('Truncated share link');
      const byte = this.bytes[this.position++];
      value += (byte % 0x80) * scale;
      if (byte < 0x80) return value;
      scale *= 0x80;
    }
    throw new RangeError('Oversized number in share link');
  }

  signed(): number {
    return unzigzag(this.unsigned());
  }

  text(): string {
    const length = this.unsigned();
    if (this.position + length > this.bytes.length) throw new RangeError('Truncated share link');
    const decoded = new TextDecoder().decode(this.bytes.subarray(this.position, this.position + length));
    this.position += length;
    return decoded;
  }
}

type PlacedItem = [x: number, y: number, variant: number];

const VARIANT_COUNT = 4;

function compareRowMajor(a: PlacedItem, b: PlacedItem): number {
  return a[1] - b[1] || a[0] - b[0] || a[2] - b[2];
}

/** Stores consecutive tiles of a row as one run, so a long wall or a filled area costs a few bytes. */
function writeRuns(writer: ByteWriter, items: PlacedItem[]) {
  const runs: Array<{ start: PlacedItem; length: number }> = [];
  for (const item of [...items].sort(compareRowMajor)) {
    const last = runs[runs.length - 1];
    const isContinuation =
      last !== undefined && item[1] === last.start[1] && item[2] === last.start[2] && item[0] === last.start[0] + last.length;
    if (isContinuation) last.length++;
    else runs.push({ start: item, length: 1 });
  }
  writer.unsigned(runs.length);
  let previousY = 0;
  let previousX = 0;
  for (const { start, length } of runs) {
    writer.signed(start[1] - previousY);
    writer.signed(start[0] - previousX);
    writer.unsigned((length - 1) * VARIANT_COUNT + start[2]);
    previousY = start[1];
    previousX = start[0] + length - 1;
  }
}

function readRuns(reader: ByteReader): PlacedItem[] {
  const runCount = reader.unsigned();
  const items: PlacedItem[] = [];
  let previousY = 0;
  let previousX = 0;
  for (let run = 0; run < runCount; run++) {
    const y = previousY + reader.signed();
    const x = previousX + reader.signed();
    const lengthAndVariant = reader.unsigned();
    const variant = lengthAndVariant % VARIANT_COUNT;
    const length = Math.floor(lengthAndVariant / VARIANT_COUNT) + 1;
    if (items.length + length > MAX_ITEMS) throw new RangeError('Too many items in share link');
    for (let offset = 0; offset < length; offset++) items.push([x + offset, y, variant]);
    previousY = y;
    previousX = x + length - 1;
  }
  return items;
}

function actionKind(action: Extract<PlayerAction, { npcIndex: number }>): 0 | 3 | 4 | 5 | 6 {
  if (action.type === 'attack') return 0;
  if (action.type === 'shove') return 3;
  return (FIRST_BINDING_KIND + BINDING_SPELL_ORDER.indexOf(action.spell)) as 4 | 5 | 6;
}

function writeBinaryPayload(payload: Payload): number[] {
  const writer = new ByteWriter();
  writer.bytes.push(BINARY_FORMAT_MARKER);
  writer.unsigned(payload.n.length);
  for (const [spawnX, spawnY, wanderRange, maxRange, aggressionRange, respawnDelayTicks, startX, startY] of payload.n) {
    writer.signed(spawnX);
    writer.signed(spawnY);
    writer.unsigned(wanderRange);
    writer.unsigned(maxRange);
    writer.unsigned(aggressionRange);
    writer.unsigned(respawnDelayTicks);
    writer.signed(startX);
    writer.signed(startY);
  }
  writeRuns(writer, payload.o.map(([x, y]): PlacedItem => [x, y, 0]));
  writeRuns(writer, payload.w);
  writeRuns(writer, payload.d ?? []);
  writeRuns(writer, (payload.g ?? []).map(([x, y, side, open]): PlacedItem => [x, y, side + 2 * open]));
  writeRuns(writer, (payload.j ?? []).map(([x, y, orientation, open]): PlacedItem => [x, y, orientation + 2 * open]));
  writer.unsigned(payload.p.length);
  for (const [x, y, kind, attackTarget, speedBit] of payload.p) {
    writer.signed(x);
    writer.signed(y);
    writer.unsigned(kind + 2 * speedBit + 4 * attackTarget);
  }
  writer.text(JSON.stringify(payload.r));
  writer.bytes.push(payload.t ? 1 : 0);
  if (payload.t) {
    writer.signed(payload.t[0]);
    writer.signed(payload.t[1]);
  }
  writer.unsigned(payload.s);
  const sectionSizes = [payload.a?.length, payload.m?.length, payload.h?.length, payload.k?.length, payload.q?.length, payload.i?.length, payload.e?.length, payload.l?.length, payload.f?.length, payload.c ? 1 : 0, payload.u ? 1 : 0, payload.x ? 1 : 0, payload.b?.length, payload.y ? 1 : 0, payload.z?.length, payload.V?.length, payload.E?.length];
  const lastUsedSection = sectionSizes.reduce((last: number, size, index) => (size ? index : last), -1);
  if (lastUsedSection >= 0) writeActions(writer, payload.a ?? []);
  if (lastUsedSection >= 1) writePlayerIndices(writer, payload.m ?? []);
  if (lastUsedSection >= 2) writeDoorSwings(writer, payload.h ?? []);
  if (lastUsedSection >= 3) writeDiagonalSwings(writer, payload.k ?? []);
  if (lastUsedSection >= 4) writeNpcTargets(writer, payload.q ?? []);
  if (lastUsedSection >= 5) writePillars(writer, payload.i ?? []);
  if (lastUsedSection >= 6) writeSteps(writer, payload.e ?? []);
  if (lastUsedSection >= 7) writeTileLabels(writer, payload.l ?? []);
  if (lastUsedSection >= 8) writeNpcLabels(writer, payload.f ?? []);
  if (lastUsedSection >= 9) writeGuideView(writer, payload.c ?? [FIT_VIEW_MODE]);
  if (lastUsedSection >= 10) writeLabelColors(writer, payload.u ?? { tiles: [], npcs: [] });
  if (lastUsedSection >= 11) writeDisplay(writer, payload.x ?? [0]);
  if (lastUsedSection >= 12) writeNpcColors(writer, payload.b ?? []);
  if (lastUsedSection >= 13) writePlayerLabels(writer, payload.y ?? { labels: [], colors: [] });
  if (lastUsedSection >= 14) writePlayerIndices(writer, payload.z ?? []);
  if (lastUsedSection >= 15) writeStepViews(writer, payload.V ?? []);
  if (lastUsedSection >= 16) writeRuns(writer, payload.E ?? []);
  return writer.bytes;
}

function overlayMask(overlay: NpcOverlayVisibility): number {
  return OVERLAY_ORDER.reduce((mask, key, index) => (overlay[key] ? mask + 2 ** index : mask), 0);
}

const DEFAULT_OVERLAY_MASK = overlayMask(DEFAULT_NPC_OVERLAYS);

function overlayOfMask(mask: number): NpcOverlayVisibility {
  const overlay = { ...DEFAULT_NPC_OVERLAYS };
  OVERLAY_ORDER.forEach((key, index) => {
    overlay[key] = Math.floor(mask / 2 ** index) % 2 === 1;
  });
  return overlay;
}

function displayTuple(display: SceneDisplay): DisplayTuple | undefined {
  const masks = display.npcOverlays.map(overlayMask);
  while (masks.length > 0 && masks[masks.length - 1] === DEFAULT_OVERLAY_MASK) masks.pop();
  const flags = (display.showBlockFlags ? BLOCK_FLAGS_BIT : 0) + (display.showPlayerPaths ? PLAYER_PATHS_BIT : 0) + (display.showMap ? 0 : MAP_HIDDEN_BIT);
  return flags === 0 && masks.length === 0 ? undefined : [flags, ...masks];
}

function writeDisplay(writer: ByteWriter, [flags, ...masks]: DisplayTuple) {
  writer.unsigned(flags);
  writer.unsigned(masks.length);
  for (const mask of masks) writer.unsigned(mask);
}

function readDisplay(reader: ByteReader): unknown[] {
  const flags = reader.unsigned();
  const count = reader.unsigned();
  if (count > MAX_NPCS) throw new RangeError('Too many NPC overlays in share link');
  return [flags, ...Array.from({ length: count }, () => reader.unsigned())];
}

function parseDisplay(value: unknown, npcCount: number): SceneDisplay | null {
  if (value === undefined) return HIDDEN_SCENE_DISPLAY;
  if (!Array.isArray(value) || value.length < 1 || value.length - 1 > npcCount) return null;
  const [flags, ...masks] = value as unknown[];
  if (!isIntegerInRange(flags, 0, MAX_DISPLAY_FLAGS) || !masks.every((mask) => isIntegerInRange(mask, 0, MAX_OVERLAY_MASK))) return null;
  return {
    showBlockFlags: (flags & BLOCK_FLAGS_BIT) !== 0,
    showPlayerPaths: (flags & PLAYER_PATHS_BIT) !== 0,
    showMap: (flags & MAP_HIDDEN_BIT) === 0,
    npcOverlays: (masks as number[]).map(overlayOfMask),
  };
}

function writeSteps(writer: ByteWriter, steps: StepTuple[]) {
  writer.unsigned(steps.length);
  for (const [tick, text] of steps) {
    writer.unsigned(tick);
    writer.text(text);
  }
}

function readSteps(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_STEPS) throw new RangeError('Too many steps in share link');
  return Array.from({ length: count }, () => [reader.unsigned(), reader.text()]);
}

function parseSteps(value: unknown): SceneStep[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_STEPS) return null;
  const steps: SceneStep[] = [];
  for (const item of value) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, MAX_STEP_TICK) || typeof item[1] !== 'string') return null;
    steps.push({ tick: item[0], text: item[1].slice(0, MAX_STEP_TEXT_LENGTH) });
  }
  return steps;
}

function writeStepViews(writer: ByteWriter, views: StepViewTuple[]) {
  writer.unsigned(views.length);
  for (const [stepIndex, ...view] of views) {
    writer.unsigned(stepIndex);
    writeGuideView(writer, view as GuideViewTuple | [mode: typeof FIT_VIEW_MODE]);
  }
}

function readStepViews(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_STEPS) throw new RangeError('Too many step views in share link');
  return Array.from({ length: count }, () => [reader.unsigned(), ...readGuideView(reader)]);
}

function parseStepViews(value: unknown, steps: SceneStep[]): SceneStep[] | null {
  if (value === undefined) return steps;
  if (!Array.isArray(value) || value.length > MAX_STEPS) return null;
  const viewed = [...steps];
  for (const item of value) {
    if (!Array.isArray(item) || !isIntegerInRange(item[0], 0, viewed.length - 1) || viewed[item[0]].view) return null;
    const view = parseGuideView(item.slice(1));
    if (!view) return null;
    viewed[item[0]] = { ...viewed[item[0]], view };
  }
  return viewed;
}

function writeTileLabels(writer: ByteWriter, labels: TileLabelTuple[]) {
  writer.unsigned(labels.length);
  for (const [x, y, text] of labels) {
    writer.signed(x);
    writer.signed(y);
    writer.text(text);
  }
}

function readTileLabels(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_TILE_LABELS) throw new RangeError('Too many labels in share link');
  return Array.from({ length: count }, () => [reader.signed(), reader.signed(), reader.text()]);
}

function writeNpcColors(writer: ByteWriter, colors: NpcColorTuple[]) {
  writer.unsigned(colors.length);
  for (const [npcIndex, rgb] of colors) {
    writer.unsigned(npcIndex);
    writer.unsigned(rgb);
  }
}

function writePlayerLabels(writer: ByteWriter, player: PlayerLabelTuples) {
  writer.unsigned(player.labels.length);
  for (const [playerIndex, text] of player.labels) {
    writer.unsigned(playerIndex);
    writer.text(text);
  }
  writer.unsigned(player.colors.length);
  for (const [playerIndex, rgb] of player.colors) {
    writer.unsigned(playerIndex);
    writer.unsigned(rgb);
  }
}

function readPlayerLabels(reader: ByteReader): unknown {
  const labelCount = reader.unsigned();
  if (labelCount > MAX_ITEMS) throw new RangeError('Too many player labels in share link');
  const labels = Array.from({ length: labelCount }, () => [reader.unsigned(), reader.text()]);
  const colorCount = reader.unsigned();
  if (colorCount > MAX_ITEMS) throw new RangeError('Too many player label colours in share link');
  const colors = Array.from({ length: colorCount }, () => [reader.unsigned(), reader.unsigned()]);
  return { labels, colors };
}

function readNpcColors(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_NPCS) throw new RangeError('Too many NPC colours in share link');
  return Array.from({ length: count }, () => [reader.unsigned(), reader.unsigned()]);
}

function writeLabelColors(writer: ByteWriter, colors: LabelColorTuples) {
  writer.unsigned(colors.tiles.length);
  for (const [x, y, rgb] of colors.tiles) {
    writer.signed(x);
    writer.signed(y);
    writer.unsigned(rgb);
  }
  writer.unsigned(colors.npcs.length);
  for (const [npcIndex, rgb] of colors.npcs) {
    writer.unsigned(npcIndex);
    writer.unsigned(rgb);
  }
}

function readLabelColors(reader: ByteReader): unknown {
  const tileCount = reader.unsigned();
  if (tileCount > MAX_TILE_LABELS) throw new RangeError('Too many label colours in share link');
  const tiles = Array.from({ length: tileCount }, () => [reader.signed(), reader.signed(), reader.unsigned()]);
  const npcCount = reader.unsigned();
  if (npcCount > MAX_NPCS) throw new RangeError('Too many NPC label colours in share link');
  const npcs = Array.from({ length: npcCount }, () => [reader.unsigned(), reader.unsigned()]);
  return { tiles, npcs };
}

function writeGuideView(writer: ByteWriter, view: GuideViewTuple | [mode: typeof FIT_VIEW_MODE]) {
  writer.unsigned(view[0]);
  if (view[0] === FIT_VIEW_MODE) return;
  if (view[0] === FOLLOW_VIEW_MODE) {
    writer.unsigned(view[1]);
    writer.unsigned(view[2]);
    return;
  }
  for (const coordinate of view.slice(1)) writer.signed(coordinate);
}

function readGuideView(reader: ByteReader): unknown[] {
  const mode = reader.unsigned();
  if (mode === FIT_VIEW_MODE) return [mode];
  if (mode === FOLLOW_VIEW_MODE) return [mode, reader.unsigned(), reader.unsigned()];
  if (mode === STATIC_VIEW_MODE) return [mode, reader.signed(), reader.signed(), reader.signed(), reader.signed()];
  throw new RangeError('Unknown guide view in share link');
}

function parseGuideView(value: unknown): GuideView | null {
  if (value === undefined) return FIT_GUIDE_VIEW;
  if (!Array.isArray(value)) return null;
  if (value[0] === FIT_VIEW_MODE) return value.length === 1 ? FIT_GUIDE_VIEW : null;
  if (value[0] === FOLLOW_VIEW_MODE) {
    const [, radius, playerIndex] = value as unknown[];
    if (value.length !== 3 || !isIntegerInRange(radius, MIN_FOLLOW_RADIUS, MAX_FOLLOW_RADIUS) || !isIntegerInRange(playerIndex, 0, MAX_ITEMS)) return null;
    return { mode: 'follow', radius, playerIndex };
  }
  if (value[0] === STATIC_VIEW_MODE) {
    const [, minX, maxX, minY, maxY] = value as unknown[];
    if (value.length !== 5 || !isCoordinate(minX) || !isCoordinate(maxX) || !isCoordinate(minY) || !isCoordinate(maxY)) return null;
    if (minX > maxX || minY > maxY) return null;
    return { mode: 'static', bounds: { minX, maxX, minY, maxY } };
  }
  return null;
}

function guideViewTuple(view: GuideView): GuideViewTuple | undefined {
  if (view.mode === 'follow') return [FOLLOW_VIEW_MODE, view.radius, view.playerIndex];
  if (view.mode === 'static') return [STATIC_VIEW_MODE, view.bounds.minX, view.bounds.maxX, view.bounds.minY, view.bounds.maxY];
  return undefined;
}

function writeNpcLabels(writer: ByteWriter, labels: NpcLabelTuple[]) {
  writer.unsigned(labels.length);
  for (const [npcIndex, text] of labels) {
    writer.unsigned(npcIndex);
    writer.text(text);
  }
}

function readNpcLabels(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_NPCS) throw new RangeError('Too many NPC labels in share link');
  return Array.from({ length: count }, () => [reader.unsigned(), reader.text()]);
}

function parseTileLabels(value: unknown): TileLabel[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_TILE_LABELS) return null;
  const labels: TileLabel[] = [];
  for (const item of value) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || typeof item[2] !== 'string') return null;
    labels.push({ x: item[0], y: item[1], text: normalizeLabel(item[2]) });
  }
  return labels;
}

function isRgb(value: unknown): value is number {
  return isIntegerInRange(value, 0, MAX_RGB);
}

function parseLabelColors(
  value: unknown,
  tileLabels: TileLabel[],
  npcs: NpcSetup[],
): { tileLabels: TileLabel[]; npcs: NpcSetup[] } | null {
  if (value === undefined) return { tileLabels, npcs };
  if (typeof value !== 'object' || value === null) return null;
  const { tiles, npcs: npcColors } = value as Record<string, unknown>;
  if (!Array.isArray(tiles) || tiles.length > MAX_TILE_LABELS || !Array.isArray(npcColors) || npcColors.length > MAX_NPCS) return null;
  const tileColors = new Map<string, string>();
  for (const item of tiles) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || !isRgb(item[2])) return null;
    tileColors.set(`${item[0]},${item[1]}`, rgbNumberToHex(item[2]));
  }
  const colorOfNpc = new Map<number, string>();
  for (const item of npcColors) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, npcs.length - 1) || !isRgb(item[1])) return null;
    colorOfNpc.set(item[0], rgbNumberToHex(item[1]));
  }
  return {
    tileLabels: tileLabels.map((label) => (tileColors.has(`${label.x},${label.y}`) ? { ...label, color: tileColors.get(`${label.x},${label.y}`) } : label)),
    npcs: npcs.map((npc, index) => (npc.label && colorOfNpc.has(index) ? { ...npc, labelColor: colorOfNpc.get(index) } : npc)),
  };
}

function playerLabelTuples(setup: SimulationSetup): PlayerLabelTuples | undefined {
  const labels = setup.players.flatMap((player, index): PlayerLabelTuples['labels'] => (player.label ? [[index, player.label]] : []));
  const colors = setup.players.flatMap((player, index): PlayerLabelTuples['colors'] => (player.label && player.labelColor ? [[index, hexToRgbNumber(player.labelColor)]] : []));
  return labels.length === 0 ? undefined : { labels, colors };
}

function parsePlayerLabels(value: unknown, players: PlayerSetup[]): PlayerSetup[] | null {
  if (value === undefined) return players;
  if (typeof value !== 'object' || value === null) return null;
  const { labels, colors } = value as Record<string, unknown>;
  if (!Array.isArray(labels) || labels.length > players.length || !Array.isArray(colors) || colors.length > players.length) return null;
  const textOfPlayer = new Map<number, string>();
  for (const item of labels) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, players.length - 1) || typeof item[1] !== 'string') return null;
    const text = normalizeLabel(item[1]);
    if (text !== '') textOfPlayer.set(item[0], text);
  }
  const colorOfPlayer = new Map<number, string>();
  for (const item of colors) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, players.length - 1) || !isRgb(item[1])) return null;
    colorOfPlayer.set(item[0], rgbNumberToHex(item[1]));
  }
  return players.map((player, index) => {
    const label = textOfPlayer.get(index);
    if (label === undefined) return player;
    const labelColor = colorOfPlayer.get(index);
    return { ...player, label, ...(labelColor ? { labelColor } : {}) };
  });
}

function parseNpcColors(value: unknown, npcs: NpcSetup[]): NpcSetup[] | null {
  if (value === undefined) return npcs;
  if (!Array.isArray(value) || value.length > MAX_NPCS) return null;
  const colorOfNpc = new Map<number, string>();
  for (const item of value) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, npcs.length - 1) || !isRgb(item[1])) return null;
    colorOfNpc.set(item[0], rgbNumberToHex(item[1]));
  }
  return npcs.map((npc, index) => (colorOfNpc.has(index) ? { ...npc, color: colorOfNpc.get(index) } : npc));
}

function labelColorTuples(setup: SimulationSetup): LabelColorTuples | undefined {
  const tiles = (setup.tileLabels ?? []).flatMap((label): LabelColorTuples['tiles'] => (label.color ? [[label.x, label.y, hexToRgbNumber(label.color)]] : []));
  const npcs = setup.npcs.flatMap((npc, index): LabelColorTuples['npcs'] => (npc.label && npc.labelColor ? [[index, hexToRgbNumber(npc.labelColor)]] : []));
  return tiles.length + npcs.length === 0 ? undefined : { tiles, npcs };
}

function parseNpcLabels(value: unknown, npcs: NpcSetup[]): NpcSetup[] | null {
  if (value === undefined) return npcs;
  if (!Array.isArray(value) || value.length > MAX_NPCS) return null;
  const labels = new Map<number, string>();
  for (const item of value) {
    if (!isTuple(item, 2) || !isIntegerInRange(item[0], 0, npcs.length - 1) || typeof item[1] !== 'string') return null;
    const text = normalizeLabel(item[1]);
    if (text !== '') labels.set(item[0], text);
  }
  return npcs.map((npc, index) => (labels.has(index) ? { ...npc, label: labels.get(index) } : npc));
}

function writePillars(writer: ByteWriter, pillars: PillarTuple[]) {
  writer.unsigned(pillars.length);
  for (const [x, y, corner] of pillars) {
    writer.signed(x);
    writer.signed(y);
    writer.unsigned(corner);
  }
}

function readPillars(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_ITEMS) throw new RangeError('Too many pillars in share link');
  return Array.from({ length: count }, () => [reader.signed(), reader.signed(), reader.unsigned()]);
}

function writeNpcTargets(writer: ByteWriter, targets: NpcTargetTuple[]) {
  writer.unsigned(targets.length);
  for (const [npcIndex, playerIndex] of targets) {
    writer.unsigned(npcIndex);
    writer.unsigned(playerIndex);
  }
}

function readNpcTargets(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_ITEMS) throw new RangeError('Too many NPC targets in share link');
  return Array.from({ length: count }, () => [reader.unsigned(), reader.unsigned()]);
}

function writePlayerIndices(writer: ByteWriter, playerIndices: number[]) {
  writer.unsigned(playerIndices.length);
  for (const playerIndex of playerIndices) writer.unsigned(playerIndex);
}

function writeDoorSwings(writer: ByteWriter, swings: DoorSwingTuple[]) {
  writer.unsigned(swings.length);
  for (const [x, y, side, flags] of swings) {
    writer.signed(x);
    writer.signed(y);
    writer.unsigned(side + 2 * flags);
  }
}

function writeDiagonalSwings(writer: ByteWriter, swings: DiagonalSwingTuple[]) {
  writer.unsigned(swings.length);
  for (const [x, y, orientation, code] of swings) {
    writer.signed(x);
    writer.signed(y);
    writer.unsigned(orientation + 2 * code);
  }
}

const FIRST_DOOR_KIND = 7;
const FIRST_DIAGONAL_DOOR_KIND = 9;

function hasNpcIndexArgument(kind: number): boolean {
  return kind === 0 || (kind >= 3 && kind < FIRST_DOOR_KIND);
}

function isDoorKind(kind: number): boolean {
  return kind === FIRST_DOOR_KIND || kind === FIRST_DOOR_KIND + 1;
}

function writeActions(writer: ByteWriter, actions: ActionTuple[]) {
  writer.unsigned(actions.length);
  for (const [playerIndex, tick, kind, ...arguments_] of actions) {
    writer.unsigned(playerIndex);
    writer.unsigned(tick);
    writer.unsigned(kind);
    if (hasNpcIndexArgument(kind)) {
      writer.unsigned(arguments_[0]);
    } else {
      writer.signed(arguments_[0]);
      writer.signed(arguments_[1] as number);
      if (isDoorKind(kind)) writer.unsigned(arguments_[2] as number);
    }
  }
}

function readActions(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_ITEMS) throw new RangeError('Too many actions in share link');
  const actions: unknown[][] = [];
  for (let index = 0; index < count; index++) {
    const [playerIndex, tick, kind] = [reader.unsigned(), reader.unsigned(), reader.unsigned()];
    if (hasNpcIndexArgument(kind)) actions.push([playerIndex, tick, kind, reader.unsigned()]);
    else if (isDoorKind(kind)) actions.push([playerIndex, tick, kind, reader.signed(), reader.signed(), reader.unsigned()]);
    else actions.push([playerIndex, tick, kind, reader.signed(), reader.signed()]);
  }
  return actions;
}

function readPlayerIndices(reader: ByteReader): number[] {
  const count = reader.unsigned();
  if (count > MAX_ITEMS) throw new RangeError('Too many players in share link');
  return Array.from({ length: count }, () => reader.unsigned());
}

function readDoorSwings(reader: ByteReader): unknown[][] {
  const count = reader.unsigned();
  if (count > MAX_ITEMS) throw new RangeError('Too many doors in share link');
  return Array.from({ length: count }, () => {
    const [x, y, packed] = [reader.signed(), reader.signed(), reader.unsigned()];
    return [x, y, packed % 2, Math.floor(packed / 2)];
  });
}

function readBinaryPayload(bytes: Uint8Array): Record<string, unknown> {
  const reader = new ByteReader(bytes);
  reader.unsigned();
  const n: unknown[][] = [];
  const npcCount = reader.unsigned();
  if (npcCount > MAX_NPCS) throw new RangeError('Too many NPCs in share link');
  for (let index = 0; index < npcCount; index++) {
    const [spawnX, spawnY] = [reader.signed(), reader.signed()];
    const [wanderRange, maxRange, aggressionRange, respawnDelayTicks] = [reader.unsigned(), reader.unsigned(), reader.unsigned(), reader.unsigned()];
    n.push([spawnX, spawnY, wanderRange, maxRange, aggressionRange, respawnDelayTicks, reader.signed(), reader.signed()]);
  }
  const o = readRuns(reader).map(([x, y]) => [x, y]);
  const w = readRuns(reader);
  const d = readRuns(reader);
  const g = readRuns(reader).map(([x, y, variant]) => [x, y, variant % 2, Math.floor(variant / 2)]);
  const j = readRuns(reader).map(([x, y, variant]) => [x, y, variant % 2, Math.floor(variant / 2)]);
  const p: unknown[][] = [];
  const playerCount = reader.unsigned();
  if (playerCount > MAX_ITEMS) throw new RangeError('Too many players in share link');
  for (let index = 0; index < playerCount; index++) {
    const [x, y] = [reader.signed(), reader.signed()];
    const flags = reader.unsigned();
    p.push([x, y, flags % 2, Math.floor(flags / 4), Math.floor(flags / 2) % 2]);
  }
  const r = JSON.parse(reader.text());
  const t = reader.unsigned() === 1 ? [reader.signed(), reader.signed()] : null;
  const s = reader.unsigned();
  const a = reader.isAtEnd ? undefined : readActions(reader);
  const m = reader.isAtEnd ? undefined : readPlayerIndices(reader);
  const h = reader.isAtEnd ? undefined : readDoorSwings(reader);
  const k = reader.isAtEnd ? undefined : readDoorSwings(reader);
  const q = reader.isAtEnd ? undefined : readNpcTargets(reader);
  const i = reader.isAtEnd ? undefined : readPillars(reader);
  const e = reader.isAtEnd ? undefined : readSteps(reader);
  const l = reader.isAtEnd ? undefined : readTileLabels(reader);
  const f = reader.isAtEnd ? undefined : readNpcLabels(reader);
  const c = reader.isAtEnd ? undefined : readGuideView(reader);
  const u = reader.isAtEnd ? undefined : readLabelColors(reader);
  const x = reader.isAtEnd ? undefined : readDisplay(reader);
  const b = reader.isAtEnd ? undefined : readNpcColors(reader);
  const y = reader.isAtEnd ? undefined : readPlayerLabels(reader);
  const z = reader.isAtEnd ? undefined : readPlayerIndices(reader);
  const V = reader.isAtEnd ? undefined : readStepViews(reader);
  const E = reader.isAtEnd ? undefined : readRuns(reader);
  if (!reader.isAtEnd) throw new RangeError('Unexpected data after share link');
  return { v: FORMAT_VERSION, n, o, w, d, g, j, p, a, m, h, k, q, i, e, V, E, l, f, c, u, x, b, y, z, r, t, s };
}

export function encodeSharedState({ setup, seed, targetTile, steps = [], guideView = FIT_GUIDE_VIEW, display = HIDDEN_SCENE_DISPLAY }: SharedState): string {
  const rules = { ...DEFAULT_WALK_RULES, ...setup.rules };
  const payload: Payload = {
    v: FORMAT_VERSION,
    n: setup.npcs.map((npc) => {
      const { wanderRange, maxRange, aggressionRange } = resolveNpcRanges(npc);
      const start = npc.start ?? npc.spawn;
      return [
        npc.spawn.x,
        npc.spawn.y,
        wanderRange,
        maxRange,
        aggressionRange,
        npc.respawnDelayTicks ?? KNIGHT_RESPAWN_TICKS,
        start.x,
        start.y,
      ];
    }),
    o: setup.blockedTiles.map((tile) => [tile.x, tile.y]),
    w: (setup.walls ?? []).map((wall) => [wall.x, wall.y, (wall.side === 'east' ? 0 : 1) + (wall.low ? 2 : 0)]),
    d: (setup.diagonalWalls ?? []).map((wall) => [wall.x, wall.y, (wall.orientation === 'slash' ? 0 : 1) + (wall.low ? 2 : 0)]),
    g: (setup.doors ?? []).map((door) => [door.x, door.y, door.side === 'east' ? 0 : 1, door.open ? 1 : 0]),
    E: [...(setup.walls ?? []), ...(setup.doors ?? [])].filter((edge) => edge.farSide).map((edge): PlacedItem => [edge.x, edge.y, edge.side === 'east' ? 0 : 1]),
    j: (setup.diagonalDoors ?? []).map((door) => [door.x, door.y, door.orientation === 'slash' ? 0 : 1, door.open ? 1 : 0]),
    p: setup.players.map((player) => [
      player.tile.x,
      player.tile.y,
      player.kind === 'blocker' ? 1 : 0,
      player.attack ? 1 + player.attack.npcIndex : 0,
      player.speed === 1 ? 0 : 1,
    ]),
    a: [
      ...setup.players.flatMap((player, playerIndex) =>
        (player.actions ?? []).map((action): ActionTuple => {
          if (action.type === 'walk') return [playerIndex, action.tick, 1, action.to.x, action.to.y];
          if (action.type === 'diagonal-door') {
            const kind = (FIRST_DIAGONAL_DOOR_KIND + (action.open ? 0 : 1)) as 9 | 10;
            return [playerIndex, action.tick, kind, action.tile.x, action.tile.y];
          }
          if (action.type === 'door') {
            const kind = (FIRST_DOOR_KIND + (action.open ? 0 : 1)) as 7 | 8;
            return [playerIndex, action.tick, kind, action.door.x, action.door.y, action.door.side === 'east' ? 0 : 1];
          }
          return [playerIndex, action.tick, actionKind(action), action.npcIndex];
        }),
      ),
      ...setup.npcs.flatMap((npc, npcIndex) =>
        (npc.actions ?? []).map((action): ActionTuple => [npcIndex, action.tick, 2, action.to.x, action.to.y]),
      ),
    ],
    h: (setup.doors ?? []).flatMap((door): DoorSwingTuple[] => {
      const flags = (door.hingeAtEnd ? 1 : 0) + (door.swingsHigh ? 2 : 0);
      return flags === 0 ? [] : [[door.x, door.y, door.side === 'east' ? 0 : 1, flags as 1 | 2 | 3]];
    }),
    k: (setup.diagonalDoors ?? []).flatMap((door): DiagonalSwingTuple[] => {
      const code = DIAGONAL_SWING_ORDER.indexOf(door.swing ?? DEFAULT_DIAGONAL_SWING);
      return code === 0 ? [] : [[door.x, door.y, door.orientation === 'slash' ? 0 : 1, code as 1 | 2 | 3]];
    }),
    m: setup.players.flatMap((player, index) => (player.swampbark ? [index] : [])),
    q: setup.npcs.flatMap((npc, index): NpcTargetTuple[] => (npc.targetPlayerId === undefined ? [] : [[index, npc.targetPlayerId]])),
    i: (setup.pillars ?? []).map((pillar): PillarTuple => [pillar.x, pillar.y, PILLAR_CORNER_ORDER.indexOf(pillar.corner) as 0 | 1 | 2 | 3]),
    e: sortedSteps(steps).map((step): StepTuple => [step.tick, step.text]),
    V: sortedSteps(steps).flatMap((step, index): StepViewTuple[] => (step.view ? [[index, ...(guideViewTuple(step.view) ?? [FIT_VIEW_MODE])]] : [])),
    l: (setup.tileLabels ?? []).map((label): TileLabelTuple => [label.x, label.y, label.text]),
    f: setup.npcs.flatMap((npc, index): NpcLabelTuple[] => (npc.label ? [[index, npc.label]] : [])),
    c: guideViewTuple(guideView),
    u: labelColorTuples(setup),
    x: displayTuple(display),
    b: setup.npcs.flatMap((npc, index): NpcColorTuple[] => (npc.color ? [[index, hexToRgbNumber(npc.color)]] : [])),
    y: playerLabelTuples(setup),
    z: setup.players.flatMap((player, index) => (player.showTrueTile ? [index] : [])),
    r: rulesOverrides(rules),
    t: targetTile ? [targetTile.x, targetTile.y] : null,
    s: seed >>> 0,
  };
  return toBase64Url(writeBinaryPayload(payload));
}

function parseNpcs(value: unknown): NpcSetup[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_NPCS) return null;
  const npcs: NpcSetup[] = [];
  for (const item of value) {
    if (!Array.isArray(item) || (item.length !== 6 && item.length !== 8)) return null;
    const [x, y, wanderRange, maxRange, aggressionRange, respawnDelayTicks, startX = x, startY = y] = item as unknown[];
    if (!isCoordinate(x) || !isCoordinate(y) || !isCoordinate(startX) || !isCoordinate(startY)) return null;
    if (!isIntegerInRange(wanderRange, 0, MAX_RANGE) || !isIntegerInRange(maxRange, 0, MAX_RANGE)) return null;
    if (!isIntegerInRange(aggressionRange, 0, MAX_RANGE) || !isIntegerInRange(respawnDelayTicks, 0, MAX_TICKS)) return null;
    npcs.push({ spawn: { x, y }, start: { x: startX, y: startY }, wanderRange, maxRange, aggressionRange, respawnDelayTicks });
  }
  return npcs;
}

function parseTiles(value: unknown): Tile[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const tiles: Tile[] = [];
  for (const item of value) {
    if (!isTuple(item, 2) || !isCoordinate(item[0]) || !isCoordinate(item[1])) return null;
    tiles.push({ x: item[0], y: item[1] });
  }
  return tiles;
}

function parseWalls(value: unknown): WallEdge[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const walls: WallEdge[] = [];
  for (const item of value) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || !isIntegerInRange(item[2], 0, 3)) return null;
    walls.push({ x: item[0], y: item[1], side: item[2] % 2 === 0 ? 'east' : 'north', ...(item[2] >= 2 ? { low: true } : {}) });
  }
  return walls;
}

function parseDiagonalWalls(value: unknown): DiagonalWall[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const walls: DiagonalWall[] = [];
  for (const item of value) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || !isIntegerInRange(item[2], 0, 3)) return null;
    walls.push({
      x: item[0],
      y: item[1],
      orientation: item[2] % 2 === 0 ? 'slash' : 'backslash',
      ...(item[2] >= 2 ? { low: true } : {}),
    });
  }
  return walls;
}

function parsePillars(value: unknown): Pillar[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const pillars: Pillar[] = [];
  for (const item of value) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || !isIntegerInRange(item[2], 0, 3)) return null;
    pillars.push({ x: item[0], y: item[1], corner: PILLAR_CORNER_ORDER[item[2]] });
  }
  return pillars;
}

function edgeKey(x: number, y: number, side: WallSide): string {
  return `${x},${y},${side}`;
}

function parseFarSideEdges(value: unknown): Set<string> | null {
  if (value === undefined) return new Set();
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const keys = new Set<string>();
  for (const item of value) {
    if (!isTuple(item, 3) || !isCoordinate(item[0]) || !isCoordinate(item[1]) || !isBit(item[2])) return null;
    keys.add(edgeKey(item[0], item[1], item[2] === 0 ? 'east' : 'north'));
  }
  return keys;
}

function withFarSides<T extends WallEdge>(edges: T[], farSideEdges: Set<string>): T[] {
  return edges.map((edge) => (farSideEdges.has(edgeKey(edge.x, edge.y, edge.side)) ? { ...edge, farSide: true } : edge));
}

function parseDoors(value: unknown): Door[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const doors: Door[] = [];
  for (const item of value) {
    const isValid = isTuple(item, 4) && isCoordinate(item[0]) && isCoordinate(item[1]) && isBit(item[2]) && isBit(item[3]);
    if (!isValid) return null;
    doors.push({ x: item[0] as number, y: item[1] as number, side: item[2] === 0 ? 'east' : 'north', open: item[3] === 1 });
  }
  return doors;
}

function parseDoorSwings(value: unknown, doors: Door[]): Door[] | null {
  if (value === undefined) return doors;
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const swings = new Map<string, number>();
  for (const item of value) {
    const isValid =
      isTuple(item, 4) && isCoordinate(item[0]) && isCoordinate(item[1]) && isBit(item[2]) && isIntegerInRange(item[3], 1, 3);
    if (!isValid) return null;
    swings.set(`${item[0]},${item[1]},${item[2]}`, item[3] as number);
  }
  const swung = doors.map((door) => {
    const flags = swings.get(`${door.x},${door.y},${door.side === 'east' ? 0 : 1}`);
    if (typeof flags !== 'number') return door;
    return { ...door, ...(flags % 2 === 1 ? { hingeAtEnd: true } : {}), ...(flags >= 2 ? { swingsHigh: true } : {}) };
  });
  const everySwingHasADoor = swings.size === doors.filter((door) => swings.has(`${door.x},${door.y},${door.side === 'east' ? 0 : 1}`)).length;
  return everySwingHasADoor ? swung : null;
}

function parseDiagonalSwings(value: unknown, doors: DiagonalDoor[]): DiagonalDoor[] | null {
  if (value === undefined) return doors;
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const swings = new Map<string, DiagonalSwing>();
  for (const item of value) {
    const isValid =
      isTuple(item, 4) && isCoordinate(item[0]) && isCoordinate(item[1]) && isBit(item[2]) && isIntegerInRange(item[3], 1, 3);
    if (!isValid) return null;
    swings.set(`${item[0]},${item[1]},${item[2]}`, DIAGONAL_SWING_ORDER[item[3] as number]);
  }
  const keyOf = (door: DiagonalDoor) => `${door.x},${door.y},${door.orientation === 'slash' ? 0 : 1}`;
  const swung = doors.map((door) => {
    const swing = swings.get(keyOf(door));
    return swing ? { ...door, swing } : door;
  });
  return swings.size === doors.filter((door) => swings.has(keyOf(door))).length ? swung : null;
}

function parseDiagonalDoors(value: unknown): DiagonalDoor[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const doors: DiagonalDoor[] = [];
  for (const item of value) {
    const isValid = isTuple(item, 4) && isCoordinate(item[0]) && isCoordinate(item[1]) && isBit(item[2]) && isBit(item[3]);
    if (!isValid) return null;
    doors.push({ x: item[0] as number, y: item[1] as number, orientation: item[2] === 0 ? 'slash' : 'backslash', open: item[3] === 1 });
  }
  return doors;
}

function parsePlayers(value: unknown): PlayerSetup[] | null {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const players: PlayerSetup[] = [];
  for (const item of value) {
    if (!Array.isArray(item) || (item.length !== 4 && item.length !== 5)) return null;
    const [x, y, kind, attackTarget, speedBit = 1] = item as unknown[];
    if (!isCoordinate(x) || !isCoordinate(y) || !isBit(kind) || !isBit(speedBit)) return null;
    if (!isIntegerInRange(attackTarget, 0, MAX_NPCS)) return null;
    players.push({
      tile: { x, y },
      kind: kind === 1 ? 'blocker' : 'regular',
      speed: speedBit === 0 ? 1 : 2,
      ...(attackTarget > 0
        ? { attack: { npcIndex: attackTarget - 1, range: SPLASH_ATTACK_RANGE, intervalTicks: SPLASH_ATTACK_INTERVAL_TICKS } }
        : {}),
    });
  }
  return players;
}

function parseActions(
  value: unknown,
  players: PlayerSetup[],
  npcs: NpcSetup[],
): { players: PlayerSetup[]; npcs: NpcSetup[] } | null {
  if (value === undefined) return { players, npcs };
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const playerActions = new Map<number, PlayerAction[]>();
  const npcActions = new Map<number, NpcAction[]>();
  for (const item of value) {
    if (!Array.isArray(item) || !isIntegerInRange(item[1], 1, MAX_ACTION_TICK)) return null;
    const [actorIndex, tick, kind] = item;
    const isNpcTargetKind = kind === 0 || (isIntegerInRange(kind, 3, FIRST_BINDING_KIND + BINDING_SPELL_ORDER.length - 1));
    if (isNpcTargetKind && item.length === 4 && isIntegerInRange(actorIndex, 0, players.length - 1) && isIntegerInRange(item[3], 0, MAX_NPCS - 1)) {
      const npcIndex = item[3];
      const action: PlayerAction =
        kind === 0
          ? { tick, type: 'attack', npcIndex }
          : kind === 3
            ? { tick, type: 'shove', npcIndex }
            : { tick, type: 'binding', spell: BINDING_SPELL_ORDER[kind - FIRST_BINDING_KIND], npcIndex };
      playerActions.set(actorIndex, [...(playerActions.get(actorIndex) ?? []), action]);
    } else if (kind === 1 && item.length === 5 && isIntegerInRange(actorIndex, 0, players.length - 1) && isCoordinate(item[3]) && isCoordinate(item[4])) {
      playerActions.set(actorIndex, [...(playerActions.get(actorIndex) ?? []), { tick, type: 'walk', to: { x: item[3], y: item[4] } }]);
    } else if (isDoorKind(kind) && item.length === 6 && isIntegerInRange(actorIndex, 0, players.length - 1) && isCoordinate(item[3]) && isCoordinate(item[4]) && isBit(item[5])) {
      const door: DoorRef = { x: item[3], y: item[4], side: item[5] === 0 ? 'east' : 'north' };
      playerActions.set(actorIndex, [...(playerActions.get(actorIndex) ?? []), { tick, type: 'door', door, open: kind === FIRST_DOOR_KIND }]);
    } else if (
      (kind === FIRST_DIAGONAL_DOOR_KIND || kind === FIRST_DIAGONAL_DOOR_KIND + 1) &&
      item.length === 5 &&
      isIntegerInRange(actorIndex, 0, players.length - 1) &&
      isCoordinate(item[3]) &&
      isCoordinate(item[4])
    ) {
      const action: PlayerAction = { tick, type: 'diagonal-door', tile: { x: item[3], y: item[4] }, open: kind === FIRST_DIAGONAL_DOOR_KIND };
      playerActions.set(actorIndex, [...(playerActions.get(actorIndex) ?? []), action]);
    } else if (kind === 2 && item.length === 5 && isIntegerInRange(actorIndex, 0, npcs.length - 1) && isCoordinate(item[3]) && isCoordinate(item[4])) {
      npcActions.set(actorIndex, [...(npcActions.get(actorIndex) ?? []), { tick, type: 'walk', to: { x: item[3], y: item[4] } }]);
    } else {
      return null;
    }
  }
  const sequencedPlayers = players.map((player, index) => {
    const actions = playerActions.get(index);
    return actions ? { ...player, actions } : player;
  });
  const sequencedNpcs = npcs.map((npc, index) => {
    const actions = npcActions.get(index);
    return actions ? { ...npc, actions } : npc;
  });
  const playersAreValid = sequencedPlayers.every((player) => {
    const actions = player.actions ?? [];
    if (actions.length === 0) return true;
    if (player.kind === 'blocker' || actions.length > MAX_ACTIONS_PER_PLAYER) return false;
    return findSequenceError(actions, { startsAttacking: Boolean(player.attack), npcSizes: npcs.map((npc) => npc.size ?? 1) }) === null;
  });
  const npcsAreValid = sequencedNpcs.every((npc) => findNpcSequenceError(npc.actions ?? []) === null);
  return playersAreValid && npcsAreValid ? { players: sequencedPlayers, npcs: sequencedNpcs } : null;
}

function parseSwampbark(value: unknown, players: PlayerSetup[]): PlayerSetup[] | null {
  if (value === undefined) return players;
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const wearers = new Set<number>();
  for (const index of value) {
    if (!isIntegerInRange(index, 0, players.length - 1) || players[index].kind === 'blocker') return null;
    wearers.add(index);
  }
  return players.map((player, index) => (wearers.has(index) ? { ...player, swampbark: true } : player));
}

function parseTrueTilePlayers(value: unknown, players: PlayerSetup[]): PlayerSetup[] | null {
  if (value === undefined) return players;
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const marked = new Set<number>();
  for (const index of value) {
    if (!isIntegerInRange(index, 0, players.length - 1)) return null;
    marked.add(index);
  }
  return players.map((player, index) => (marked.has(index) ? { ...player, showTrueTile: true } : player));
}

function parseNpcTargets(value: unknown, npcs: NpcSetup[], players: PlayerSetup[]): NpcSetup[] | null {
  if (value === undefined) return npcs;
  if (!Array.isArray(value) || value.length > MAX_ITEMS) return null;
  const targets = new Map<number, number>();
  for (const pair of value) {
    if (!isTuple(pair, 2)) return null;
    const [npcIndex, playerIndex] = pair;
    if (!isIntegerInRange(npcIndex, 0, npcs.length - 1) || !isIntegerInRange(playerIndex, 0, players.length - 1)) return null;
    targets.set(npcIndex, playerIndex);
  }
  return npcs.map((npc, index) => (targets.has(index) ? { ...npc, targetPlayerId: targets.get(index) } : npc));
}

function parseRules(value: unknown): WalkRules | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const rules: WalkRules = { ...DEFAULT_WALK_RULES };
  for (const key of RULE_KEYS) {
    if (!(key in value)) continue;
    const candidate = (value as Record<string, unknown>)[key];
    const expected = DEFAULT_WALK_RULES[key];
    if (typeof expected === 'boolean') {
      if (typeof candidate !== 'boolean') return null;
      Object.assign(rules, { [key]: candidate });
    } else if (key === 'moveChancePerTick') {
      if (typeof candidate !== 'number' || !(candidate >= 0 && candidate <= 1)) return null;
      rules.moveChancePerTick = candidate;
    } else {
      if (!isIntegerInRange(candidate, 0, MAX_TICKS)) return null;
      Object.assign(rules, { [key]: candidate });
    }
  }
  return rules.pidShuffleMinTicks <= rules.pidShuffleMaxTicks ? rules : null;
}

export function decodeSharedState(encoded: string): SharedState | null {
  let payload: unknown;
  try {
    const bytes = fromBase64Url(encoded);
    payload = bytes[0] === BINARY_FORMAT_MARKER ? readBinaryPayload(bytes) : JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (typeof payload !== 'object' || payload === null) return null;
  const { v, n, o, w, d, g, j, p, a, m, h, k, q, i, e, V, E, l, f, c, u, x, b, y, z, r, t, s } = payload as Record<string, unknown>;
  if (v !== FORMAT_VERSION || !isIntegerInRange(s, 0, MAX_SEED)) return null;

  const npcs = parseNpcs(n);
  const blockedTiles = parseTiles(o);
  const farSideEdges = parseFarSideEdges(E);
  const plainWalls = parseWalls(w);
  const walls = plainWalls && farSideEdges && withFarSides(plainWalls, farSideEdges);
  const diagonalWalls = parseDiagonalWalls(d);
  const plainDoors = parseDoors(g);
  const swungDoors = plainDoors && parseDoorSwings(h, plainDoors);
  const doors = swungDoors && farSideEdges && withFarSides(swungDoors, farSideEdges);
  const plainDiagonalDoors = parseDiagonalDoors(j);
  const diagonalDoors = plainDiagonalDoors && parseDiagonalSwings(k, plainDiagonalDoors);
  const parsedPlayers = parsePlayers(p);
  const dressedPlayers = parsedPlayers && parseSwampbark(m, parsedPlayers);
  const sequenced = npcs && dressedPlayers && parseActions(a, dressedPlayers, npcs);
  const targetedNpcs = sequenced && parseNpcTargets(q, sequenced.npcs, sequenced.players);
  const pillars = parsePillars(i);
  const rules = parseRules(r ?? {});
  const plainSteps = parseSteps(e);
  const steps = plainSteps && parseStepViews(V, plainSteps);
  const tileLabels = parseTileLabels(l);
  const labelledNpcs = targetedNpcs && parseNpcLabels(f, targetedNpcs);
  const coloredLabels = tileLabels && labelledNpcs && parseLabelColors(u, tileLabels, labelledNpcs);
  const coloredNpcs = coloredLabels && parseNpcColors(b, coloredLabels.npcs);
  const labelledPlayers = sequenced && parsePlayerLabels(y, sequenced.players);
  const markedPlayers = labelledPlayers && parseTrueTilePlayers(z, labelledPlayers);
  const guideView = parseGuideView(c);
  const display = npcs && parseDisplay(x, npcs.length);
  if (!display || !coloredLabels || !coloredNpcs || !markedPlayers || !steps || !guideView || !sequenced ||  !blockedTiles || !walls || !diagonalWalls || !doors || !diagonalDoors || !pillars || !rules) return null;

  let targetTile: Tile | null = null;
  if (t !== null && t !== undefined) {
    const parsed = parseTiles([t]);
    if (!parsed) return null;
    targetTile = parsed[0];
  }

  return {
    setup: { blockedTiles, walls, doors, diagonalWalls, diagonalDoors, pillars, tileLabels: coloredLabels.tileLabels, npcs: coloredNpcs, players: markedPlayers, rules },
    seed: s,
    targetTile,
    steps: sortedSteps(steps),
    guideView,
    display,
  };
}

export function readSharedStateFromLocation(): SharedState | null {
  const encoded = new URLSearchParams(window.location.search).get(SHARE_QUERY_PARAM);
  return encoded ? decodeSharedState(encoded) : null;
}

const VIEW_SCENE_PATH = /^\/tools\/(?:simulator|npc-walk)\/view\/([^/]+)\/?$/;
const GUIDE_SCENE_PATH = /^\/tools\/(?:simulator|npc-walk)\/guide-scene\/([^/]+)\/?$/;
const VIEW_GUIDE_SCENE_PATH = /^\/tools\/(?:simulator|npc-walk)\/view\/guide\/([^/]+)\/?$/;

export function readSceneIdFromLocation(): string | null {
  const match = window.location.pathname.match(VIEW_SCENE_PATH);
  if (match && match[1] !== 'guide') return decodeURIComponent(match[1]);
  return new URLSearchParams(window.location.search).get(SCENE_QUERY_PARAM);
}

export function readGuideNameFromLocation(): string | null {
  const match = window.location.pathname.match(GUIDE_SCENE_PATH) ?? window.location.pathname.match(VIEW_GUIDE_SCENE_PATH);
  return match ? decodeURIComponent(match[1]) : null;
}

/** The view-only page of a saved scene or guide scene, which shows just the time controls and the guide steps. */
export function viewPathOf(target: { sceneId: string } | { guideName: string }): string {
  return 'guideName' in target
    ? `/tools/simulator/view/guide/${encodeURIComponent(target.guideName)}`
    : `/tools/simulator/view/${encodeURIComponent(target.sceneId)}`;
}

export function isViewPath(pathname: string): boolean {
  return VIEW_GUIDE_SCENE_PATH.test(pathname) || VIEW_SCENE_PATH.test(pathname);
}

export function removeShareFromLocation(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(SHARE_QUERY_PARAM) && !url.searchParams.has(SCENE_QUERY_PARAM)) return;
  url.searchParams.delete(SHARE_QUERY_PARAM);
  url.searchParams.delete(SCENE_QUERY_PARAM);
  window.history.replaceState(window.history.state, '', url);
}
