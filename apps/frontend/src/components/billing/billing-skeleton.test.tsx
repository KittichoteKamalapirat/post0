import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { BillingSkeleton } from './billing-skeleton';

afterEach(cleanup);
it('reserves a single summary and two disclosures for Pro', () => {
  render(<BillingSkeleton free={false} />);
  const loading = screen.getByRole('status', { name: 'Loading billing details' });
  expect(loading.children).toHaveLength(4);
  expect(loading.querySelector('button')).toBeNull();
  expect(screen.getByText('Manage your workspace subscription.')).toBeTruthy();
});
it('reserves two pricing cards and the period selector for Free', () => {
  render(<BillingSkeleton free />);
  expect(screen.getByRole('status').lastElementChild?.children).toHaveLength(2);
  expect(screen.getByText(/free plan/)).toBeTruthy();
});
