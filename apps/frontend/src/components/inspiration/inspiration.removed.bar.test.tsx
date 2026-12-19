import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RemovedBar } from './inspiration.removed.bar';

vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('offers Undo and lets the person take the removal back', () => {
  const onUndo = vi.fn();
  render(<RemovedBar lifted={false} onUndo={onUndo} onDismiss={vi.fn()} />);

  expect(screen.getByText('Removed.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));

  expect(onUndo).toHaveBeenCalledTimes(1);
});

it('goes away by itself after ten seconds', () => {
  const onDismiss = vi.fn();
  render(<RemovedBar lifted={false} onUndo={vi.fn()} onDismiss={onDismiss} />);

  act(() => {
    vi.advanceTimersByTime(9999);
  });
  expect(onDismiss).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(1);
  });
  expect(onDismiss).toHaveBeenCalledTimes(1);
});
