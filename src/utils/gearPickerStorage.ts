import { INVENTORY_SLOT_COUNT, MAX_ITEM_QUANTITY, emptyInventory, serializeInventory } from '../types/gear';
import type { GearInventory, GearLoadoutSlots, SerializedInventory } from '../types/gear';

const DRAFT_KEY = 'gear:draft';

export interface GearPickerDraft {
  slots: GearLoadoutSlots;

  inventory: GearInventory;
  loadoutName: string;

  savedSlug: string | null;
}

type StoredDraft = Omit<GearPickerDraft, 'inventory'> & Partial<SerializedInventory>;

const EMPTY_DRAFT: GearPickerDraft = { slots: {}, inventory: emptyInventory(), loadoutName: '', savedSlug: null };

function parseQuantity(raw: unknown): number {
  return Number.isInteger(raw) && (raw as number) > 0 && (raw as number) <= MAX_ITEM_QUANTITY ? (raw as number) : 1;
}

export function parseInventory(rawItemIds: unknown, rawQuantities?: unknown): GearInventory {
  if (!Array.isArray(rawItemIds) || rawItemIds.length !== INVENTORY_SLOT_COUNT) return emptyInventory();
  const quantities = Array.isArray(rawQuantities) ? rawQuantities : [];
  return rawItemIds.map((itemId, index) =>
    Number.isInteger(itemId) && itemId > 0 ? { itemId: itemId as number, quantity: parseQuantity(quantities[index]) } : null,
  );
}

export function loadGearPickerDraft(): GearPickerDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return { ...EMPTY_DRAFT, inventory: emptyInventory() };
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    return {
      slots: parsed.slots ?? {},
      inventory: parseInventory(parsed.inventory, parsed.inventoryQuantities),
      loadoutName: parsed.loadoutName ?? '',
      savedSlug: parsed.savedSlug ?? null,
    };
  } catch {
    return { ...EMPTY_DRAFT, inventory: emptyInventory() };
  }
}

export function saveGearPickerDraft(draft: GearPickerDraft): void {
  try {
    const { inventory, ...rest } = draft;
    const stored: StoredDraft = { ...rest, ...serializeInventory(inventory) };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(stored));
  } catch {

  }
}
