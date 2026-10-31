import { useEffect, useState } from 'react';
import { myGearLoadouts } from '../../api';
import type { GearLoadout } from '../../types/gear';
import './Gearpicker.css';

const NEW_LOADOUT_VALUE = '';

interface Props {
  token: string;
  currentSlug: string | null;
  refreshKey: number;
  onSelectNew: () => void;
  onSelectLoadout: (loadout: GearLoadout) => void;
}

export default function MyLoadoutSelect({ token, currentSlug, refreshKey, onSelectNew, onSelectLoadout }: Props) {
  const [loadouts, setLoadouts] = useState<GearLoadout[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    myGearLoadouts(token)
      .then(setLoadouts)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load your loadouts'));
  }, [token, refreshKey]);

  function handleChange(slug: string) {
    if (slug === NEW_LOADOUT_VALUE) {
      onSelectNew();
      return;
    }
    const chosen = loadouts.find((loadout) => loadout.slug === slug);
    if (chosen) onSelectLoadout(chosen);
  }

  return (
    <>
      <label className="gear-picker-field-label" htmlFor="gear-my-loadouts">
        Your loadouts
      </label>
      <select
        id="gear-my-loadouts"
        className="gear-picker-input"
        value={currentSlug ?? NEW_LOADOUT_VALUE}
        onChange={(e) => handleChange(e.target.value)}
      >
        <option value={NEW_LOADOUT_VALUE}>+ New loadout</option>
        {loadouts.map((loadout) => (
          <option key={loadout.slug} value={loadout.slug}>
            {loadout.name || `Untitled (${loadout.slug})`}
          </option>
        ))}
      </select>
      {error && <p className="gear-picker-feedback gear-picker-feedback--error">{error}</p>}
    </>
  );
}
