import { MAX_ITEM_QUANTITY } from '../types/gear';

const YELLOW = '#ffff00';
const WHITE = '#ffffff';
const GREEN = '#00ff80';

const THOUSAND_THRESHOLD = 100_000;
const MILLION_THRESHOLD = 10_000_000;

const SUFFIX_MULTIPLIERS: Record<string, number> = { k: 1_000, m: 1_000_000, b: 1_000_000_000 };
const QUANTITY_INPUT_RE = /^(\d+(?:\.\d+)?)([kmb])?$/;

export function formatItemQuantity(quantity: number): { text: string; color: string } {
  if (quantity >= MILLION_THRESHOLD) return { text: `${Math.floor(quantity / 1_000_000)}M`, color: GREEN };
  if (quantity >= THOUSAND_THRESHOLD) return { text: `${Math.floor(quantity / 1_000)}K`, color: WHITE };
  return { text: String(quantity), color: YELLOW };
}

export function parseQuantityInput(input: string): number | null {
  const match = QUANTITY_INPUT_RE.exec(input.trim().toLowerCase().replace(/,/g, ''));
  if (!match) return null;
  const [, amount, suffix] = match;
  const quantity = Math.floor(Number(amount) * (suffix ? SUFFIX_MULTIPLIERS[suffix] : 1));
  return quantity >= 1 ? Math.min(quantity, MAX_ITEM_QUANTITY) : null;
}
