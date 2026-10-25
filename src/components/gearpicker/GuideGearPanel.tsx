import GearLoadoutGuideCard from './GearLoadoutGuideCard';
import GearInventoryGuideCard from './GearInventoryGuideCard';
import type { GuideLoadoutKey } from './guideLoadoutKeys';

interface Props {
  mode: 'equipment' | 'inventory';
  guideKey: GuideLoadoutKey;
}

export default function GuideGearPanel({ mode, guideKey }: Props) {
  if (mode === 'equipment') return <GearLoadoutGuideCard guideKey={guideKey} />;
  return <GearInventoryGuideCard guideKey={guideKey} />;
}
