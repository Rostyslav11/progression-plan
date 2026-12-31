import { useState } from 'react';
import { formatNumber, parseAmount } from '@/shared/text';

type Props = {
  label: string;
  value: number | undefined;
  onChange: (value: number) => void;
};

/** A big number that can be typed over, for when the buttons take too many taps. */
export function NumberBox({ label, value, onChange }: Props) {
  // What is being typed stands until the value changes some other way. An iPhone keeps the
  // field focused when a button is tapped, so leaving the field is not enough to go by.
  const [typed, setTyped] = useState<{ text: string; value: number | undefined } | null>(null);
  const shown = typed && typed.value === value ? typed.text : value === undefined ? '' : formatNumber(value);
  return (
    <span className="fit" data-text={shown || '–'}>
      <input
        inputMode="decimal"
        enterKeyHint="done"
        autoComplete="off"
        aria-label={label}
        placeholder="–"
        value={shown}
        onFocus={(event) => event.target.select()}
        onBlur={() => setTyped(null)}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        onChange={(event) => {
          const amount = parseAmount(event.target.value);
          setTyped({ text: event.target.value, value: amount ?? value });
          if (amount !== null) onChange(amount);
        }}
      />
    </span>
  );
}
