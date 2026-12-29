import type { InputHTMLAttributes } from 'react';
import { NumericFormat } from 'react-number-format';

import { Input } from '@/components/ui/input';
import { numberSeparators } from '@/lib/format';

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'size'
> & {
  /** Normalized numeric string ("1500.5"), "" when empty. */
  value: string;
  onValueChange: (value: string) => void;
  /** Max decimals the user can type (2 for amounts). */
  decimals?: number;
};

/**
 * Number field with the browser's language decimal separator ("1500,5" in es-AR) that hands back the
 * normalized value ("1500.5"). No thousands separators: next to them, a decimal comma is confusing.
 * A "," always types the decimals, also where the language uses "." (en-US). In es-AR, a "." typed
 * out of habit ("1.500") is ignored, so it's 1500.
 */
export function NumberInput({ value, onValueChange, decimals = 2, ...props }: Props) {
  const { decimal } = numberSeparators();
  return (
    <NumericFormat
      {...props}
      customInput={Input}
      value={value}
      valueIsNumericString
      onValueChange={(values) => onValueChange(values.value)}
      decimalSeparator={decimal}
      allowedDecimalSeparators={[decimal, ',']}
      decimalScale={decimals}
      allowNegative={false}
      inputMode="decimal"
    />
  );
}
