export type EquipmentSlot =
  | 'head'
  | 'cape'
  | 'neck'
  | 'weapon'
  | 'body'
  | 'shield'
  | 'legs'
  | 'hands'
  | 'feet'
  | 'ring'
  | 'ammo';

export interface EquipmentItem {
  id: number;
  name: string;
  slot: EquipmentSlot;
  isTwoHanded: boolean;
  bonuses: {
    stabAttack: number;
    slashAttack: number;
    crushAttack: number;
    rangeAttack: number;
    magicAttack: number;
    stabDefence: number;
    slashDefence: number;
    crushDefence: number;
    rangeDefence: number;
    magicDefence: number;
    strength: number;
    rangedStrength: number;
    prayer: number;
    magicDamage: number;
  };
}

export interface EquipmentDataResponse {
  items: EquipmentItem[];
  sourceVersion: string;
}

export interface ListedItem {
  id: number;
  name: string;
  stackable?: boolean;
}

export interface ItemListResponse {
  items: ListedItem[];
  sourceVersion: string;
}

export const INVENTORY_COLUMNS = 4;
export const INVENTORY_ROWS = 7;
export const INVENTORY_SLOT_COUNT = INVENTORY_COLUMNS * INVENTORY_ROWS;

export const MAX_ITEM_QUANTITY = 2_147_483_647;

export interface InventorySlot {
  itemId: number;
  quantity: number;
}

export type GearInventory = (InventorySlot | null)[];

export function emptyInventory(): GearInventory {
  return Array.from({ length: INVENTORY_SLOT_COUNT }, () => null);
}

/** Wire/storage shape: parallel arrays, so loadouts saved before quantities existed stay valid. */
export interface SerializedInventory {
  inventory: (number | null)[];
  inventoryQuantities: number[];
}

export function serializeInventory(inventory: GearInventory): SerializedInventory {
  return {
    inventory: inventory.map((slot) => slot?.itemId ?? null),
    inventoryQuantities: inventory.map((slot) => slot?.quantity ?? 1),
  };
}

export type GearLoadoutSlots = Partial<Record<EquipmentSlot, number>>;

export const EQUIPMENT_SLOT_ORDER: EquipmentSlot[] = [
  'head', 'cape', 'neck', 'weapon', 'body', 'shield', 'legs', 'hands', 'feet', 'ring', 'ammo',
];

export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: 'Head',
  cape: 'Cape',
  neck: 'Neck',
  weapon: 'Weapon',
  body: 'Body',
  shield: 'Shield',
  legs: 'Legs',
  hands: 'Hands',
  feet: 'Feet',
  ring: 'Ring',
  ammo: 'Ammo',
};

export interface GearLoadout {
  _id: string;
  slug: string;
  userId?: string;
  username?: string;
  name?: string;
  slots: GearLoadoutSlots;
  inventory?: (number | null)[];
  inventoryQuantities?: number[];
  createdAt: string;
  updatedAt: string;
}

export interface GuideLoadoutAssignment {
  guideKey: string;
  slug: string;
}

export const SPLASH_SAFE_MAGIC_ATTACK_THRESHOLD = -64;
