import { useEffect, useMemo, useState } from 'react';
import OSRSPanel from '../osrs/OSRSPanel';
import InventoryGrid from './InventoryGrid';
import GuideGearStatus from './GuideGearStatus';
import { useGuideLoadout } from './useGuideLoadout';
import { fetchItemList } from '../../api';
import { PANEL_ASSETS_STONE } from './gearpickerAssets';
import { parseInventory } from '../../utils/gearPickerStorage';
import type { ListedItem } from '../../types/gear';
import './Gearpicker.css';

interface Props {
  guideKey: string;
}

export default function GearInventoryGuideCard({ guideKey }: Props) {
  const { loadout, error: loadoutError } = useGuideLoadout(guideKey);
  const [itemList, setItemList] = useState<ListedItem[]>([]);
  const [itemListError, setItemListError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchItemList()
      .then((data) => {
        if (!cancelled) setItemList(data.items);
      })
      .catch((err) => {
        if (!cancelled) setItemListError(err instanceof Error ? err.message : 'Failed to load setup');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const itemNamesById = useMemo(() => new Map(itemList.map((item) => [item.id, item.name])), [itemList]);
  const stackableItemIds = useMemo(() => new Set(itemList.filter((item) => item.stackable).map((item) => item.id)), [itemList]);
  const inventory = useMemo(() => parseInventory(loadout?.inventory, loadout?.inventoryQuantities), [loadout]);

  const error = loadoutError ?? itemListError;
  const body =
    loadout && !error ? (
      <InventoryGrid inventory={inventory} itemNamesById={itemNamesById} stackableItemIds={stackableItemIds} />
    ) : (
      <GuideGearStatus error={error} />
    );

  return <OSRSPanel assets={PANEL_ASSETS_STONE} borderType="stone" type="side" width={240} content={body} />;
}
