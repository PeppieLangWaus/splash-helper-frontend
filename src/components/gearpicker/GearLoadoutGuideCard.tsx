import { useEffect, useMemo, useState } from 'react';
import OSRSPanel from '../osrs/OSRSPanel';
import EquipmentDisplay from './EquipmentDisplay';
import GuideGearStatus from './GuideGearStatus';
import { useGuideLoadout } from './useGuideLoadout';
import { fetchEquipmentData } from '../../api';
import { PANEL_ASSETS_STONE } from './gearpickerAssets';
import type { EquipmentItem } from '../../types/gear';
import './Gearpicker.css';

interface Props {
  guideKey: string;
}

export default function GearLoadoutGuideCard({ guideKey }: Props) {
  const { loadout, error: loadoutError } = useGuideLoadout(guideKey);
  const [items, setItems] = useState<EquipmentItem[]>([]);
  const [itemsError, setItemsError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchEquipmentData()
      .then((equipment) => {
        if (!cancelled) setItems(equipment.items);
      })
      .catch((err) => {
        if (!cancelled) setItemsError(err instanceof Error ? err.message : 'Failed to load setup');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const error = loadoutError ?? itemsError;
  const body =
    loadout && !error ? (
      <div className="gear-picker-equipment-col">
        <EquipmentDisplay slots={loadout.slots} itemsById={itemsById} />
      </div>
    ) : (
      <GuideGearStatus error={error} />
    );

  return <OSRSPanel assets={PANEL_ASSETS_STONE} borderType="stone" type="side" width={240} content={body} />;
}
