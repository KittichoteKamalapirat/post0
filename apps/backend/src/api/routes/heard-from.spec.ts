import { PostHogService } from '@post0/nestjs-libraries/posthog/posthog.service';
import { HeardFromDto } from '@post0/nestjs-libraries/dtos/users/heard-from.dto';
import { validate } from 'class-validator';
import { UsersController } from './users.controller';

describe('how did you hear about us', () => {
  const controller = Object.create(UsersController.prototype);
  const capture = jest
    .spyOn(PostHogService, 'capture')
    .mockResolvedValue(undefined);
  const answer = (cookies = {}, headers = {}) =>
    controller.heardFrom({ id: 'user-1' }, { source: 'chatgpt' }, { cookies, headers });

  beforeEach(() => capture.mockClear());

  it('keeps the answer on the PostHog person', async () => {
    await expect(answer()).resolves.toEqual({ success: true });
    expect(capture).toHaveBeenCalledWith('user-1', 'heard_from_answered', {
      source: 'chatgpt',
      $set: { heard_from: 'chatgpt' },
    });
  });

  it('ignores an admin viewing the account', async () => {
    await answer({ impersonate: 'user-1' });
    await answer({}, { impersonate: 'user-1' });
    expect(capture).not.toHaveBeenCalled();
  });

  it('only accepts a listed source', async () => {
    const errors = (source: unknown) =>
      validate(Object.assign(new HeardFromDto(), { source }));
    await expect(errors('reddit')).resolves.toHaveLength(0);
    await expect(errors('my email is a@b.c')).resolves.toHaveLength(1);
  });
});
