export const LABEL_COLORS_STORAGE_KEY = 'npcWalkSimulator.recentLabelColors';
export const MAX_RECENT_LABEL_COLORS = 5;

type ColorStorage = Pick<Storage, 'getItem' | 'setItem'>;

const HEX_COLOR = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#rrggbb` in lower case from `#rgb`, `rgb`, `#rrggbb` or `rrggbb`; null when the text is not a hex colour. */
export function normalizeHexColor(input: string): string | null {
  const digits = input.trim().match(HEX_COLOR)?.[1]?.toLowerCase();
  if (!digits) return null;
  return `#${digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits}`;
}

export function hexToRgbNumber(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

export function rgbNumberToHex(rgb: number): string {
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** `colors` with `color` moved to the front, keeping only the most recent distinct ones. */
export function withRecentColor(colors: ReadonlyArray<string>, color: string): string[] {
  return [color, ...colors.filter((existing) => existing !== color)].slice(0, MAX_RECENT_LABEL_COLORS);
}

function browserStorage(): ColorStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadRecentLabelColors(storage: ColorStorage | null = browserStorage()): string[] {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(LABEL_COLORS_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    const valid = stored.flatMap((entry) => (typeof entry === 'string' ? [normalizeHexColor(entry)] : [])).filter((entry) => entry !== null);
    return valid.reduceRight<string[]>((recent, color) => withRecentColor(recent, color), []);
  } catch {
    return [];
  }
}

export function saveRecentLabelColors(colors: ReadonlyArray<string>, storage: ColorStorage | null = browserStorage()): void {
  try {
    storage?.setItem(LABEL_COLORS_STORAGE_KEY, JSON.stringify(colors));
  } catch {
    // Without storage the recent colours are simply not remembered.
  }
}
