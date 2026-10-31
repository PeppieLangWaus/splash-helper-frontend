import type { CSSProperties } from 'react';

interface Props {
  name: string;
  size?: number;
  style?: CSSProperties;
}

export default function MaterialIcon({ name, size = 22, style }: Props) {
  return (
    <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: size, ...style }}>
      {name}
    </span>
  );
}
