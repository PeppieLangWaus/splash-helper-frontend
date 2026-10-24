import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';
import PixelText from '../PixelText';
import { colors } from '../../theme';
import { parseQuantityInput } from '../../utils/itemQuantity';

interface Props {
  x: number;
  y: number;
  initialQuantity: number;
  onSubmit: (quantity: number) => void;
  onClose: () => void;
}

export default function QuantityPrompt({ x, y, initialQuantity, onSubmit, onClose }: Props) {
  const promptRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  const [text, setText] = useState(String(initialQuantity));
  const quantity = parseQuantityInput(text);

  useLayoutEffect(() => {
    const prompt = promptRef.current;
    if (!prompt) return;
    const { width, height } = prompt.getBoundingClientRect();
    setPosition({
      left: Math.max(0, Math.min(x, window.innerWidth - width)),
      top: Math.max(0, Math.min(y, window.innerHeight - height)),
    });
  }, [x, y]);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    function closeOnOutsidePress(event: MouseEvent) {
      if (!promptRef.current?.contains(event.target as Node)) onClose();
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('mousedown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onClose]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (quantity === null) return;
    onSubmit(quantity);
    onClose();
  }

  return createPortal(
    <form ref={promptRef} className="quantity-prompt" style={position} onSubmit={handleSubmit}>
      <PixelText text="Enter amount:" fontSize={16} color={colors.textMuted} />
      <input
        ref={inputRef}
        className="quantity-prompt__input"
        type="text"
        inputMode="text"
        aria-label="Quantity (for example 500, 10k or 2.5m)"
        aria-invalid={quantity === null}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>,
    document.body,
  );
}
