import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogoutComponent } from './logout.component';

const { fetchMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
}));

vi.mock('@gitroom/react/helpers/delete.dialog', () => ({
  deleteDialog: vi.fn().mockResolvedValue(true),
}));

vi.mock('@gitroom/helpers/utils/custom.fetch', () => ({
  useFetch: () => fetchMock,
}));

vi.mock('@gitroom/react/helpers/variable.context', () => ({
  useVariables: () => ({ isGeneral: true, isSecured: false }),
}));

vi.mock('@gitroom/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

describe('LogoutComponent', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockReturnValue(new Promise(() => {}));
  });

  it('asks the backend to clear the domain auth cookie in non-secure mode', async () => {
    render(<LogoutComponent />);

    fireEvent.click(screen.getByText('Logout from Post0'));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/user/logout', {
        method: 'POST',
      });
    });
  });
});
