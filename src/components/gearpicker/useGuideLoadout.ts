import { useEffect, useState } from 'react';
import { fetchGuideLoadout } from '../../api';
import type { GearLoadout } from '../../types/gear';

interface Result {
  guideKey: string;
  loadout: GearLoadout | null;
  error: string | null;
}

export function useGuideLoadout(guideKey: string): { loadout: GearLoadout | null; error: string | null } {
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchGuideLoadout(guideKey)
      .then((loadout) => {
        if (!cancelled) setResult({ guideKey, loadout, error: null });
      })
      .catch((err) => {
        if (!cancelled) setResult({ guideKey, loadout: null, error: err instanceof Error ? err.message : 'Failed to load setup' });
      });
    return () => {
      cancelled = true;
    };
  }, [guideKey]);

  return result?.guideKey === guideKey ? result : { loadout: null, error: null };
}
