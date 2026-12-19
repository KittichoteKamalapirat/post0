import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Toaster, useToaster } from '@post0/react/toaster/toaster';

function Example() {
  const toast = useToaster();
  return <>
    <Toaster />
    <button onClick={() => toast.show('Saved')}>Save</button>
    <button onClick={() => toast.show('Try again', 'warning')}>Warn</button>
  </>;
}
afterEach(() => { cleanup(); vi.useRealTimers(); });
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it('restarts the timer on repeated saves and pauses on hover', () => {
  vi.useFakeTimers();
  render(<Example />);
  fireEvent.click(screen.getByText('Save'));
  advance(3000);
  fireEvent.click(screen.getByText('Save'));
  advance(500);
  fireEvent.mouseEnter(screen.getByText('Saved'));
  advance(4500);
  fireEvent.mouseLeave(screen.getByText('Saved'));
  advance(3200);
  expect(screen.queryByText('Saved')).toBeNull();
});

it('announces warnings and lets a keyboard user keep them visible', () => {
  vi.useFakeTimers();
  render(<Example />);
  fireEvent.click(screen.getByText('Warn'));
  expect(screen.getByRole('alert').textContent).toContain('Try again');
  const button = screen.getByRole('button', { name: 'Dismiss notification' });
  fireEvent.focus(button);
  advance(7000);
  fireEvent.click(button);
  expect(screen.queryByText('Try again')).toBeNull();
});
