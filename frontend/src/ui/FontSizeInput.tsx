import { useState } from 'react';

interface Props {
  value: number;
  min: number;
  max: number;
  onChange: (size: number) => void;
}

// The text size typed as a whole number (D-59). Each whole number in range applies as it is typed; leaving
// the box or Enter puts back the size in use, so a half-typed or refused number does not stay on screen.
export default function FontSizeInput({ value, min, max, onChange }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  const apply = (s: string) => {
    setTyped(s);
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      if (n >= min && n <= max) {
        onChange(n);
      }
    }
  };
  return (
    <label>
      글자 크기{' '}
      <input
        type="number"
        className="font-size-input"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={typed ?? String(value)}
        onChange={(e) => apply(e.target.value)}
        onBlur={() => setTyped(null)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            setTyped(null);
          }
        }}
      />
    </label>
  );
}
