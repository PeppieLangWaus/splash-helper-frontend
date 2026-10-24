import GearLoadoutGuideCard from './GearLoadoutGuideCard';
import GearInventoryGuideCard from './GearInventoryGuideCard';

interface Props {
  mode: 'equipment' | 'inventory';
  slug: string;
}

export default function GuideGearPanel({ mode, slug }: Props) {
  if (mode === 'equipment') return <GearLoadoutGuideCard slug={slug} />;
  return <GearInventoryGuideCard slug={slug} />;
}
