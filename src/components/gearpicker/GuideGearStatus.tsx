import PixelText from '../PixelText';
import { colors } from '../../theme';
import './Gearpicker.css';

interface Props {
  error: string | null;
}

export default function GuideGearStatus({ error }: Props) {
  return (
    <p className="gear-loadout-card__status">
      {error ? (
        <PixelText text={error} fontSize={13.6} color={colors.dangerText} />
      ) : (
        <PixelText text="Loading…" fontSize={13.6} color={colors.textMuted} />
      )}
    </p>
  );
}
