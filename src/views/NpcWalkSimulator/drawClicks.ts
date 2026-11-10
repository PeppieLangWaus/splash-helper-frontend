import type { ClickColor } from '../../simulator/playerClicks';
import type { PixelPoint } from './drawSpells';

const FRAMES_PER_CLICK = 4;
const CLICK_SPRITE_SCALE = 0.9;

const imagesByColor: Record<ClickColor, Array<HTMLImageElement | undefined>> = {
  red: [],
  yellow: [],
};
const imageLoadListeners = new Set<() => void>();

/** Calls `listener` whenever a click frame finishes loading, so the scene can be drawn again with it. */
export function subscribeToClickImageLoads(listener: () => void): () => void {
  imageLoadListeners.add(listener);
  return () => {
    imageLoadListeners.delete(listener);
  };
}

function loadClickImages(): void {
  if (typeof Image === 'undefined') return;
  for (const color of Object.keys(imagesByColor) as ClickColor[]) {
    for (let frame = 0; frame < FRAMES_PER_CLICK; frame++) {
      const image = new Image();
      image.onload = () => {
        imagesByColor[color][frame] = image;
        for (const listener of imageLoadListeners) listener();
      };
      image.src = `/assets/icons/click/${color}/${frame}.png`;
    }
  }
}

loadClickImages();

/** The click animation spreads its frames evenly over the tick the click happens on, and holds the last one once the tick is over. */
export function clickFrameAt(progress: number): number {
  return Math.min(FRAMES_PER_CLICK - 1, Math.max(0, Math.floor(progress * FRAMES_PER_CLICK)));
}

/** The in-game click marker, centred on `at`; drawn with hard pixel edges like the game's own. */
export function drawClickMarker(ctx: CanvasRenderingContext2D, color: ClickColor, [x, y]: PixelPoint, progress: number): void {
  const image = imagesByColor[color][clickFrameAt(progress)];
  if (!image) return;
  const width = image.naturalWidth * CLICK_SPRITE_SCALE;
  const height = image.naturalHeight * CLICK_SPRITE_SCALE;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  ctx.restore();
}
