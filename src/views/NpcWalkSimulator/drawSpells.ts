import type { BindingSpell } from '../../simulator/rules';
import type { AttackKind } from '../../simulator/simulation';

export type PixelPoint = [x: number, y: number];

const SPELL_ICON_URLS: Record<BindingSpell, string> = {
  bind: '/assets/icons/spells/binding/bind.png',
  snare: '/assets/icons/spells/binding/snare.png',
  entangle: '/assets/icons/spells/binding/entangle.png',
};

const spellImages = new Map<BindingSpell, HTMLImageElement>();
const imageLoadListeners = new Set<() => void>();

/** Calls `listener` whenever a spell image finishes loading, so the scene can be drawn again with it. */
export function subscribeToSpellImageLoads(listener: () => void): () => void {
  imageLoadListeners.add(listener);
  return () => {
    imageLoadListeners.delete(listener);
  };
}

function loadSpellImages(): void {
  if (typeof Image === 'undefined') return;
  for (const [spell, url] of Object.entries(SPELL_ICON_URLS) as Array<[BindingSpell, string]>) {
    const image = new Image();
    image.onload = () => {
      spellImages.set(spell, image);
      for (const listener of imageLoadListeners) listener();
    };
    image.src = url;
  }
}

loadSpellImages();

export const CAST_EFFECT_TICKS = 2;
const FLIGHT_TICKS = 0.55;
const CASTER_FLASH_TICKS = 0.5;

export const SPELL_COLORS: Record<AttackKind, string> = {
  splash: '#c4b5fd',
  shove: '#fb923c',
  bind: '#f5b83d',
  snare: '#a3e635',
  entangle: '#22c55e',
};

export interface CastPhase {
  /** 0 to 1 along the flight, or null once the spell has landed or when it is thrown by hand. */
  flight: number | null;
  /** 0 to 1 through the impact, or null while the spell is still in the air. */
  impact: number | null;
}

/** `ticksSinceLanding` counts from the tick the attack landed, including how far the models have slid through it. */
export function castPhase(ticksSinceLanding: number, isProjectile: boolean): CastPhase | null {
  if (ticksSinceLanding < 0 || ticksSinceLanding >= CAST_EFFECT_TICKS) return null;
  const impactStart = isProjectile ? FLIGHT_TICKS : 0;
  return {
    flight: isProjectile && ticksSinceLanding < FLIGHT_TICKS ? ticksSinceLanding / FLIGHT_TICKS : null,
    impact: ticksSinceLanding >= impactStart ? (ticksSinceLanding - impactStart) / (CAST_EFFECT_TICKS - impactStart) : null,
  };
}

function easeOut(fraction: number): number {
  return 1 - (1 - fraction) ** 3;
}

function lerp(from: PixelPoint, to: PixelPoint, fraction: number): PixelPoint {
  return [from[0] + (to[0] - from[0]) * fraction, from[1] + (to[1] - from[1]) * fraction];
}

function glow(ctx: CanvasRenderingContext2D, [x, y]: PixelPoint, radius: number, color: string, alpha: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function ring(ctx: CanvasRenderingContext2D, [x, y]: PixelPoint, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

function drawFlight(ctx: CanvasRenderingContext2D, from: PixelPoint, to: PixelPoint, flight: number, color: string, cell: number): void {
  const head = lerp(from, to, easeOut(flight));
  const tail = lerp(from, to, Math.max(0, easeOut(flight) - 0.35));
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = cell * 0.22;
  ctx.beginPath();
  ctx.moveTo(...tail);
  ctx.lineTo(...head);
  ctx.stroke();
  ctx.globalAlpha = 1;
  glow(ctx, head, cell * 0.7, color, 0.9);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(head[0], head[1], cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
}

function drawSplashImpact(ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number): void {
  const radius = cell * (0.5 + 1.1 * spread);
  ring(ctx, at, radius);
  for (let spoke = 0; spoke < 8; spoke++) {
    const angle = (spoke * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(at[0] + Math.cos(angle) * radius * 0.55, at[1] + Math.sin(angle) * radius * 0.55);
    ctx.lineTo(at[0] + Math.cos(angle) * radius * 1.25, at[1] + Math.sin(angle) * radius * 1.25);
    ctx.stroke();
  }
}

function drawShoveImpact(ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number): void {
  const radius = cell * (0.4 + 0.9 * spread);
  ring(ctx, at, radius);
  for (let spoke = 0; spoke < 4; spoke++) {
    const angle = Math.PI / 4 + (spoke * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(at[0] + Math.cos(angle) * radius * 0.3, at[1] + Math.sin(angle) * radius * 0.3);
    ctx.lineTo(at[0] + Math.cos(angle) * radius * 1.4, at[1] + Math.sin(angle) * radius * 1.4);
    ctx.stroke();
  }
}

function drawBindImpact(ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number): void {
  const tightening = 1 - easeOut(Math.min(1, spread * 2));
  ring(ctx, at, cell * (0.6 + 1.0 * tightening));
  ring(ctx, at, cell * (0.9 + 1.0 * tightening));
  for (let knot = 0; knot < 4; knot++) {
    const angle = (knot * Math.PI) / 2 + Math.PI / 4;
    const distance = cell * (0.75 + 1.0 * tightening);
    ctx.beginPath();
    ctx.arc(at[0] + Math.cos(angle) * distance, at[1] + Math.sin(angle) * distance, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSnareImpact(ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number): void {
  const radius = cell * (0.7 + 0.6 * easeOut(Math.min(1, spread * 2)));
  ring(ctx, at, radius);
  ctx.save();
  ctx.beginPath();
  ctx.arc(at[0], at[1], radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.lineWidth = Math.max(1.5, cell * 0.08);
  for (let line = -3; line <= 3; line++) {
    const offset = (line * radius) / 3;
    ctx.beginPath();
    ctx.moveTo(at[0] + offset - radius, at[1] - radius);
    ctx.lineTo(at[0] + offset + radius, at[1] + radius);
    ctx.moveTo(at[0] + offset + radius, at[1] - radius);
    ctx.lineTo(at[0] + offset - radius, at[1] + radius);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEntangleImpact(ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number): void {
  const radius = cell * 1.15;
  const growth = easeOut(Math.min(1, spread * 2));
  ring(ctx, at, radius * growth);
  for (let vine = 0; vine < 3; vine++) {
    const start = (vine * Math.PI * 2) / 3 + growth * Math.PI;
    ctx.beginPath();
    for (let step = 0; step <= 16; step++) {
      const along = step / 16;
      const angle = start + along * Math.PI * 1.6;
      const distance = radius * growth * (0.2 + 0.8 * along);
      const point: PixelPoint = [at[0] + Math.cos(angle) * distance, at[1] + Math.sin(angle) * distance];
      if (step === 0) ctx.moveTo(...point);
      else ctx.lineTo(...point);
    }
    ctx.stroke();
  }
}

const IMPACT_DRAWERS: Record<AttackKind, (ctx: CanvasRenderingContext2D, at: PixelPoint, spread: number, cell: number) => void> = {
  splash: drawSplashImpact,
  shove: drawShoveImpact,
  bind: drawBindImpact,
  snare: drawSnareImpact,
  entangle: drawEntangleImpact,
};

export interface CastEffect {
  kind: AttackKind;
  from: PixelPoint;
  to: PixelPoint;
  ticksSinceLanding: number;
  cell: number;
}

/** A spell flies from the caster to the NPC, then breaks over it in a big burst that shows the kind of spell; a shove only bursts. */
export function drawCastEffect(ctx: CanvasRenderingContext2D, { kind, from, to, ticksSinceLanding, cell }: CastEffect): void {
  const phase = castPhase(ticksSinceLanding, kind !== 'shove');
  if (!phase) return;
  const color = SPELL_COLORS[kind];
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  if (kind !== 'shove' && ticksSinceLanding < CASTER_FLASH_TICKS) {
    const flash = ticksSinceLanding / CASTER_FLASH_TICKS;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 1 - flash;
    ring(ctx, from, cell * (0.5 + 0.7 * easeOut(flash)));
    ctx.globalAlpha = 1;
  }
  if (phase.flight !== null) drawFlight(ctx, from, to, phase.flight, color, cell);
  if (phase.impact !== null) {
    const fade = 1 - phase.impact ** 2;
    glow(ctx, to, cell * (1 + 0.8 * easeOut(phase.impact)), color, 0.4 * fade);
    ctx.globalAlpha = fade;
    ctx.lineWidth = Math.max(1.75, cell * 0.14);
    IMPACT_DRAWERS[kind](ctx, to, phase.impact, cell);
  }
  ctx.restore();
}

/** A badge for a binding spell, centred on (x, y), drawn in the spell's colour on a dark disc. */
export function drawSpellIcon(ctx: CanvasRenderingContext2D, spell: BindingSpell, [x, y]: PixelPoint, radius: number): void {
  const color = SPELL_COLORS[spell];
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(21, 17, 13, 0.94)';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, radius * 0.18);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const image = spellImages.get(spell);
  if (image) {
    const fit = (radius * 1.55) / Math.max(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, x - (image.naturalWidth * fit) / 2, y - (image.naturalHeight * fit) / 2, image.naturalWidth * fit, image.naturalHeight * fit);
    ctx.restore();
    return;
  }

  ctx.lineWidth = Math.max(1.2, radius * 0.2);
  ctx.translate(x, y);
  if (spell === 'bind') {
    for (const offset of [-0.28, 0.28]) {
      ctx.beginPath();
      ctx.arc(offset * radius, 0, radius * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (spell === 'snare') {
    ctx.beginPath();
    for (const line of [-0.38, 0, 0.38]) {
      ctx.moveTo(line * radius, -0.62 * radius);
      ctx.lineTo(line * radius, 0.62 * radius);
      ctx.moveTo(-0.62 * radius, line * radius);
      ctx.lineTo(0.62 * radius, line * radius);
    }
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-0.55 * radius, 0.5 * radius);
    ctx.bezierCurveTo(-0.7 * radius, -0.25 * radius, 0.1 * radius, 0.35 * radius, 0.2 * radius, -0.3 * radius);
    ctx.bezierCurveTo(0.25 * radius, -0.5 * radius, 0.45 * radius, -0.55 * radius, 0.58 * radius, -0.5 * radius);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.2 * radius, 0.05 * radius, radius * 0.14, 0, Math.PI * 2);
    ctx.arc(0.5 * radius, -0.05 * radius, radius * 0.14, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}
