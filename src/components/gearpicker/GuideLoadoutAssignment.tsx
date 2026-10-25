import { useEffect, useState } from 'react';
import { adminAssignGuideLoadout, adminListGuideLoadouts, adminUnassignGuideLoadout } from '../../api';
import { GUIDE_LOADOUT_OPTIONS } from './guideLoadoutKeys';
import type { GuideLoadoutAssignment as Assignment } from '../../types/gear';
import './Gearpicker.css';

interface Props {
  slug: string;
  token: string;
}

export default function GuideLoadoutAssignment({ slug, token }: Props) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedKey, setSelectedKey] = useState<string>(GUIDE_LOADOUT_OPTIONS[0].key);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminListGuideLoadouts(token)
      .then(setAssignments)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load guide setups'));
  }, [token]);

  const guidesUsingThisLoadout = GUIDE_LOADOUT_OPTIONS.filter((option) =>
    assignments.some((assignment) => assignment.guideKey === option.key && assignment.slug === slug),
  );
  const selectedAssignment = assignments.find((assignment) => assignment.guideKey === selectedKey);
  const selectedGuideUsesThisLoadout = selectedAssignment?.slug === slug;

  async function applyChange(change: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await change();
      setAssignments(await adminListGuideLoadouts(token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update guide setup');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <label className="gear-picker-field-label" htmlFor="gear-guide-assignment">
        Show in guide
      </label>
      <select
        id="gear-guide-assignment"
        className="gear-picker-input"
        value={selectedKey}
        onChange={(e) => setSelectedKey(e.target.value)}
      >
        {GUIDE_LOADOUT_OPTIONS.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
          </option>
        ))}
      </select>
      <div className="gear-picker-btn-row">
        <button
          type="button"
          className="gear-picker-btn gear-picker-btn--secondary"
          onClick={() => void applyChange(() => adminAssignGuideLoadout(selectedKey, slug, token))}
          disabled={busy || selectedGuideUsesThisLoadout}
        >
          {selectedGuideUsesThisLoadout ? 'Assigned' : 'Assign to guide'}
        </button>
        {selectedAssignment && (
          <button
            type="button"
            className="gear-picker-btn gear-picker-btn--secondary"
            onClick={() => void applyChange(() => adminUnassignGuideLoadout(selectedKey, token))}
            disabled={busy}
          >
            Unassign
          </button>
        )}
      </div>
      {guidesUsingThisLoadout.length > 0 && (
        <span className="gear-picker-hint">
          Currently shown in: {guidesUsingThisLoadout.map((option) => option.label).join(', ')}
        </span>
      )}
      {error && <p className="gear-picker-feedback gear-picker-feedback--error">{error}</p>}
    </>
  );
}
