import { expect, it, vi } from 'vitest';
import { changeSchedule, loadSchedule } from './mobile-schedule';

vi.mock('@post0/helpers/utils/custom.fetch', () => ({}));
vi.mock('@post0/react/form/button', () => ({}));
vi.mock('@post0/react/translation/get.transation.service.client', () => ({}));
vi.mock('@post0/react/helpers/delete.dialog', () => ({}));

it('saves or cancels only the chosen destination with the original version', async () => {
  const post = {
    id: 'destination',
    version: '2026-12-13T12:00:00Z',
    content: 'hello',
    publishTime: 1800000000000,
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(post))
    .mockResolvedValue(new Response(null, { status: 409 }));
  const loaded = await loadSchedule(fetch, post.id);
  expect(loaded).toEqual(post);
  const change = {
    action: 'save' as const,
    publishTime: post.publishTime,
    content: 'updated',
  };
  expect((await changeSchedule(fetch, loaded!, change))?.status).toBe(409);
  expect(fetch).toHaveBeenLastCalledWith('/posts/destination/scheduled', {
    method: 'PUT',
    body: JSON.stringify({ ...change, version: post.version }),
  });
  await changeSchedule(fetch, loaded!, { action: 'cancel' });
  expect(fetch).toHaveBeenLastCalledWith('/posts/destination/scheduled', {
    method: 'PUT',
    body: JSON.stringify({ action: 'cancel', version: post.version }),
  });
});

it('rejects a schedule for another destination or a failed request', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ id: 'wrong', version: 'old', publishTime: 1800000000000 })
    )
    .mockRejectedValue(new Error('offline'));
  expect(await loadSchedule(fetch, 'current')).toBeNull();
  expect(await loadSchedule(fetch, 'current')).toBeNull();
});
