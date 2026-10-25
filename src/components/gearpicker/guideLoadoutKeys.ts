export const GUIDE_LOADOUT_OPTIONS = [
  { key: 'normal-knight', label: 'Normal Knight guide' },
  { key: 'optimal-setup', label: 'Optimal setup guide' },
] as const;

export type GuideLoadoutKey = (typeof GUIDE_LOADOUT_OPTIONS)[number]['key'];
