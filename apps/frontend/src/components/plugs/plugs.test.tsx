import { expect, it, vi } from 'vitest';
import { eligibleChannels } from './plugs';

vi.mock('./plug', () => ({ Plug: vi.fn() }));
vi.mock('@post0/helpers/utils/custom.fetch', () => ({ useFetch: vi.fn() }));
vi.mock('@post0/react/helpers/image.with.fallback', () => ({
  default: vi.fn(),
}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({
  useT: vi.fn(),
}));

it('only offers ready channels with an enabled action from the server', () => {
  const channel = { identifier: 'threads', name: 'T', picture: '', id: 'one' };
  const provider: Parameters<typeof eligibleChannels>[1][number] = {
    ...channel,
    plugs: [
      {
        title: 'Reply',
        description: '',
        runEveryMilliseconds: 1,
        methodName: 'reply',
        fields: [],
      },
    ],
  };
  expect(eligibleChannels([channel], [])).toEqual([]);
  expect(eligibleChannels([channel], [{ ...provider, plugs: [] }])).toEqual([]);
  expect(
    eligibleChannels(
      [
        channel,
        { ...channel, disabled: true },
        { ...channel, refreshNeeded: true },
        { ...channel, inBetweenSteps: true },
        { ...channel, identifier: 'youtube' },
      ],
      [provider]
    )
  ).toEqual([{ ...channel, provider }]);
});
