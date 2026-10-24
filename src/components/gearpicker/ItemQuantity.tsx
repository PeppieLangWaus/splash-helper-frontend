import PixelText from '../PixelText';
import { formatItemQuantity } from '../../utils/itemQuantity';

const QUANTITY_FONT_SIZE_PX = 16;

export default function ItemQuantity({ quantity }: { quantity: number }) {
  const { text, color } = formatItemQuantity(quantity);
  return (
    <span className="inventory-slot__quantity">
      <PixelText text={text} fontSize={QUANTITY_FONT_SIZE_PX} color={color} />
    </span>
  );
}
