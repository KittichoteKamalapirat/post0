import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsPicker } from './settings-picker';

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));
const options = [
  { value: '', label: 'Automatic (Asia/Bangkok)' },
  { value: 'America/New_York', label: 'Eastern time' },
];
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('searches by city and selects a timezone with the keyboard', async () => {
  const onChange = vi.fn();
  render(<SettingsPicker label="Timezone" options={options} value="" onChange={onChange} />);
  const input = screen.getByLabelText('Timezone');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: 'new york' } });
  await screen.findByText('Eastern time');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onChange).toHaveBeenCalledWith('America/New_York');
});

it('preserves the empty value for the automatic timezone', async () => {
  const onChange = vi.fn();
  render(<SettingsPicker label="Timezone" options={options} value="America/New_York" onChange={onChange} />);
  fireEvent.focus(screen.getByLabelText('Timezone'));
  fireEvent.mouseDown(await screen.findByText('Automatic (Asia/Bangkok)'));
  expect(onChange).toHaveBeenCalledWith('');
});
