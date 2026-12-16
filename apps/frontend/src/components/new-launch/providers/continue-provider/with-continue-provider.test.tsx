import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { FacebookContinue } from './facebook/facebook.continue';
import { YoutubeContinue } from './youtube/youtube.continue';

vi.mock('@gitroom/react/translation/get.transation.service.client', () => ({
  useT: () => (_key: string, fallback: string) => fallback,
}));

vi.mock(
  '@gitroom/frontend/components/launches/helpers/use.custom.provider.function',
  () => ({
    useCustomProviderFunction: () => ({ get: vi.fn() }),
  })
);

describe('Channel selection', () => {
  beforeAll(() => {
    vi.stubGlobal('React', React);
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });
  afterEach(cleanup);

  it.each([
    {
      Provider: YoutubeContinue,
      title: 'Choose a YouTube channel',
      payload: { id: 'b' },
    },
    {
      Provider: FacebookContinue,
      title: 'Choose a Facebook Page',
      payload: { page: 'b' },
    },
  ])(
    'keeps the selection exclusive and sends the correct payload for $title',
    ({ Provider, title, payload }) => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      render(
        <Provider
          onSave={onSave}
          existingId={['existing']}
          initialData={[
            { id: 'existing', name: 'Already connected' },
            {
              id: 'a',
              name: 'Studio',
              picture: { data: { url: '/photo.png' } },
            },
            {
              id: 'b',
              name: 'Very long channel name',
              username: '@demo',
              subscriberCount: '123',
            },
          ]}
        />
      );
      const save = screen.getByRole('button', { name: 'Save' });
      expect(save.hasAttribute('disabled')).toBe(true);
      expect(screen.getByRole('radiogroup', { name: title })).toBeTruthy();
      expect(screen.getAllByRole('radio')).toHaveLength(2);
      fireEvent.click(screen.getByText('Studio'));
      fireEvent.click(screen.getByText('@demo'));
      expect(
        screen.getByRole('radio', { checked: true }).getAttribute('value')
      ).toBe('b');
      fireEvent.click(save);
      expect(onSave).toHaveBeenCalledWith(payload);
    }
  );
});
