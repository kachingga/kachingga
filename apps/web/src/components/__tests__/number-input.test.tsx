import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { NumberInput } from '@/components/number-input';

function Field({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberInput aria-label="Monto" value={value} onValueChange={setValue} />
      <output>{value}</output>
    </>
  );
}

function asBrowser(language: string) {
  Object.defineProperty(window.navigator, 'language', { value: language, configurable: true });
}

describe('NumberInput', () => {
  afterEach(() => asBrowser('es-AR'));

  it('shows the Argentine format while keeping the normalized value', async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.type(screen.getByLabelText('Monto'), '1500,5');
    expect(screen.getByLabelText('Monto')).toHaveValue('1500,5');
    expect(screen.getByRole('status')).toHaveTextContent('1500.5');
  });

  it('ignores a "." typed as thousands out of habit ("1.500" is 1500)', async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.type(screen.getByLabelText('Monto'), '1.500,25');
    expect(screen.getByLabelText('Monto')).toHaveValue('1500,25');
    expect(screen.getByRole('status')).toHaveTextContent('1500.25');
  });

  it('allows two decimals at most', async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.type(screen.getByLabelText('Monto'), '10,999');
    expect(screen.getByRole('status')).toHaveTextContent('10.99');
  });

  it('shows a stored value formatted', () => {
    render(<Field initial="31100" />);
    expect(screen.getByLabelText('Monto')).toHaveValue('31100');
  });

  it('follows the browser language', async () => {
    asBrowser('en-US');
    const user = userEvent.setup();
    render(<Field />);
    await user.type(screen.getByLabelText('Monto'), '1500.5');
    expect(screen.getByLabelText('Monto')).toHaveValue('1500.5');
    expect(screen.getByRole('status')).toHaveTextContent('1500.5');
  });

  it('takes "," as decimals in an English browser, two at most', async () => {
    asBrowser('en-US');
    const user = userEvent.setup();
    render(<Field />);
    const input = screen.getByLabelText('Monto');
    await user.type(input, '309121');
    expect(input).toHaveValue('309121'); // no thousands separators
    await user.type(input, ',449');
    expect(input).toHaveValue('309121.44');
    expect(screen.getByRole('status')).toHaveTextContent('309121.44');
    await user.tab();
    expect(input).toHaveValue('309121.44');
  });

  it('can be edited again after leaving it, without the thousands getting in the way', async () => {
    asBrowser('en-US');
    const user = userEvent.setup();
    render(<Field initial="309121" />);
    const input = screen.getByLabelText('Monto');
    expect(input).toHaveValue('309121');
    await user.type(input, '5,5');
    expect(input).toHaveValue('3091215.5');
    expect(screen.getByRole('status')).toHaveTextContent('3091215.5');
  });
});
