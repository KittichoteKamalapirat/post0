import {
  BadBody,
  RefreshToken,
} from '@post0/nestjs-libraries/integrations/social.abstract';
import { CommentsService } from './comments.service';

const at = (hour: number) => `2027-01-01T0${hour}:00:00+0000`;
const said = (id: string, hour: number, own = false) => ({
  id,
  text: `Words of ${id}`,
  author: own ? 'andy' : 'fan',
  own,
  createdAt: at(hour),
});
const comment = (
  id: string,
  hour: number,
  replies: ReturnType<typeof said>[] = [],
  own = false
) => ({
  ...said(id, hour, own),
  post: { id: 'p', text: 'My post', url: 'https://instagram.com/p/1' },
  replies,
});

const channels = [
  { id: 'insta', providerIdentifier: 'instagram-standalone', name: 'Andy' },
  { id: 'tube', providerIdentifier: 'youtube', name: 'Andy YT' },
  {
    id: 'off',
    providerIdentifier: 'instagram-standalone',
    name: 'Old',
    disabled: true,
  },
  {
    id: 'halfway',
    providerIdentifier: 'instagram-standalone',
    name: 'New',
    inBetweenSteps: true,
  },
].map((channel) => ({
  type: 'social',
  inBetweenSteps: false,
  token: 'secret',
  internalId: `in-${channel.id}`,
  picture: 'a',
  disabled: false,
  deletedAt: null as Date | null,
  refreshNeeded: false,
  tokenExpiration: new Date(Date.now() + 86_400_000),
  ...channel,
}));

const setup = (list: any[] = channels) => {
  const provider = {
    replyMaxLength: 300,
    commentsOpen: () => true,
    getComments: jest.fn(async (): Promise<any[]> => []),
    replyToComment: jest.fn(async () => said('new', 9, true)),
  };
  const refresh = jest.fn(
    async (): Promise<any> => ({ accessToken: 'renewed' })
  );
  const service = new CommentsService(
    {
      getSocialIntegration: (id: string) =>
        id === 'instagram-standalone' ? provider : {},
      getCommentPlatforms: () => ['Instagram'],
    } as any,
    {
      getIntegrationsList: async () => list,
      getIntegrationById: async (org: string, id: string) =>
        org === 'org' ? list.find((channel) => channel.id === id) : null,
    } as any,
    { refresh } as any
  );
  return { service, provider, refresh };
};

const body = { integration: 'insta', comment: 'c1', message: ' Thanks! ' };
const env = process.env;

beforeEach(() => {
  process.env = { ...env, POST0_COMMENTS_ENABLED: 'true' };
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  process.env = env;
  jest.restoreAllMocks();
});

it('does nothing while the switch is off', async () => {
  process.env.POST0_COMMENTS_ENABLED = 'false';
  const { service, provider } = setup();
  await expect(service.getComments('org')).rejects.toMatchObject({
    status: 404,
  });
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 404,
  });
  expect(provider.getComments).not.toHaveBeenCalled();
  expect(provider.replyToComment).not.toHaveBeenCalled();
});

it('leaves out a platform whose comments are not open yet', async () => {
  const { service, provider } = setup();
  provider.commentsOpen = () => false;
  await expect(service.getComments('org')).resolves.toMatchObject({
    channels: [],
  });
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 404,
  });
  expect(provider.replyToComment).not.toHaveBeenCalled();
});

it('reads only channels that can, newest first, and never shows a token', async () => {
  const { service, provider } = setup();
  provider.getComments.mockResolvedValue([
    comment('old', 1),
    comment('answered', 2, [said('b', 5, true), said('a', 3)]),
    comment('backAgain', 2, [said('c', 3, true), said('d', 4)]),
    comment('alone', 6, [], true),
    comment('ownAsked', 6, [said('e', 7)], true),
  ]);
  const page = await service.getComments('org');

  expect(provider.getComments).toHaveBeenCalledTimes(1);
  expect(provider.getComments).toHaveBeenCalledWith('secret', 'in-insta');
  expect(page.channels).toEqual([
    {
      id: 'insta',
      name: 'Andy',
      picture: 'a',
      identifier: 'instagram-standalone',
      replyMaxLength: 300,
      failed: false,
    },
  ]);
  expect(page.comments.map(({ id, waiting }) => [id, waiting])).toEqual([
    ['ownAsked', true],
    ['answered', false],
    ['backAgain', true],
    ['old', true],
  ]);
  expect(page.comments[1].replies.map(({ id }) => id)).toEqual(['a', 'b']);
  expect(JSON.stringify(page)).not.toContain('secret');
});

it('keeps the other channels when one fails', async () => {
  const { service, provider } = setup([
    channels[0],
    { ...channels[0], id: 'second', internalId: 'in-second' },
    { ...channels[0], id: 'lost', refreshNeeded: true },
  ]);
  provider.getComments
    .mockRejectedValueOnce(new BadBody('instagram', '{}', '{}'))
    .mockResolvedValueOnce([comment('c', 1)]);
  const page = await service.getComments('org');
  expect(page.channels.map(({ failed }) => failed)).toEqual([
    true,
    false,
    true,
  ]);
  expect(page.comments.map(({ channel }) => channel)).toEqual(['second']);
});

it('renews a token once when the platform refuses it', async () => {
  const { service, provider, refresh } = setup();
  provider.replyToComment.mockRejectedValueOnce(
    new RefreshToken('instagram', '{}', '{}')
  );
  await expect(service.reply('org', body)).resolves.toMatchObject({
    own: true,
  });
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(provider.replyToComment).toHaveBeenLastCalledWith(
    'renewed',
    'c1',
    'Thanks!'
  );

  provider.replyToComment.mockRejectedValue(
    new RefreshToken('instagram', '{}', '{}')
  );
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 502,
  });
  expect(refresh).toHaveBeenCalledTimes(2);
});

it('says so when the connection is lost', async () => {
  const { service, provider, refresh } = setup([
    { ...channels[0], tokenExpiration: new Date(0) },
  ]);
  refresh.mockResolvedValue(false);
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 400,
    message: expect.stringContaining('Channels page'),
  });
  expect(provider.replyToComment).not.toHaveBeenCalled();
});

it('answers only from a channel of the workspace that can', async () => {
  const { service, provider } = setup();
  for (const [org, integration] of [
    ['other', 'insta'],
    ['org', 'tube'],
    ['org', 'off'],
    ['org', 'nobody'],
  ]) {
    await expect(
      service.reply(org, { ...body, integration })
    ).rejects.toMatchObject({ status: 404 });
  }
  await expect(
    service.reply('org', { ...body, message: 'a'.repeat(301) })
  ).rejects.toMatchObject({ status: 400 });
  expect(provider.replyToComment).not.toHaveBeenCalled();
});

it('shows the reason of the platform, and hides its raw errors', async () => {
  const { service, provider } = setup();
  provider.replyToComment.mockRejectedValueOnce(
    new BadBody('instagram', '{}', '{}', 'This comment was deleted')
  );
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 400,
    message: 'This comment was deleted',
  });
  provider.replyToComment.mockRejectedValueOnce(
    new BadBody('instagram', '{"token":"x"}', '{}', 'Unknown Error')
  );
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 400,
    message: 'Your reply was not accepted. Try again.',
  });
  // the connection broke, nobody knows if the reply is there
  provider.replyToComment.mockRejectedValueOnce(new Error('timeout'));
  await expect(service.reply('org', body)).rejects.toMatchObject({
    status: 502,
  });
});
