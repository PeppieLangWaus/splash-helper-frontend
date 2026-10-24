import { useEffect, useState } from 'react';
import { fetchGearLoadout } from '../../api';
import type { GearLoadout } from '../../types/gear';

interface Result {
  slug: string;
  loadout: GearLoadout | null;
  error: string | null;
}

export function useGuideLoadout(slug: string): { loadout: GearLoadout | null; error: string | null } {
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchGearLoadout(slug)
      .then((loadout) => {
        if (!cancelled) setResult({ slug, loadout, error: null });
      })
      .catch((err) => {
        if (!cancelled) setResult({ slug, loadout: null, error: err instanceof Error ? err.message : 'Failed to load setup' });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return result?.slug === slug ? result : { loadout: null, error: null };
}
