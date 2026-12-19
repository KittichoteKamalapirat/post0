import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  GetInspirationsDto,
  InspirationUrlDto,
  SaveInspirationDto,
  UpdateInspirationDto,
} from './inspiration.dto';

// as the global ValidationPipe({ transform: true }) reads a request
const read = async <T extends object>(type: new () => T, plain: object) => {
  const value = plainToInstance(type, plain);
  return { value, errors: await validate(value) };
};

describe('GetInspirationsDto', () => {
  it('starts at the first page with no filter', async () => {
    const { value, errors } = await read(GetInspirationsDto, {});

    expect(errors).toHaveLength(0);
    expect(value).toMatchObject({ page: 1 });
    expect(value.unused).toBeUndefined();
  });

  it('reads the query string', async () => {
    const { value, errors } = await read(GetInspirationsDto, {
      page: '3',
      platform: 'youtube',
      channelId: 'c1',
      unused: 'true',
      search: 'hook',
    });

    expect(errors).toHaveLength(0);
    expect(value).toMatchObject({
      page: 3,
      platform: 'youtube',
      channelId: 'c1',
      unused: true,
      search: 'hook',
    });
  });

  it('reads anything but true as not asking for unused links only', async () => {
    const { value } = await read(GetInspirationsDto, { unused: 'false' });

    expect(value.unused).toBe(false);
  });

  it.each([
    ['a page below the first', { page: '0' }],
    ['a page that is no number', { page: 'abc' }],
    ['a search that is too long', { search: 'x'.repeat(201) }],
  ])('refuses %s', async (_name, query) => {
    expect((await read(GetInspirationsDto, query)).errors).not.toHaveLength(0);
  });
});

describe('InspirationUrlDto', () => {
  it('needs a link of a sensible length', async () => {
    expect(
      (await read(InspirationUrlDto, { url: 'https://x.y/z' })).errors
    ).toHaveLength(0);
    expect((await read(InspirationUrlDto, {})).errors).not.toHaveLength(0);
    expect(
      (
        await read(InspirationUrlDto, {
          url: 'https://x.y/' + 'a'.repeat(2048),
        })
      ).errors
    ).not.toHaveLength(0);
  });
});

describe('SaveInspirationDto', () => {
  it('takes a note and channels, both optional', async () => {
    expect(
      (await read(SaveInspirationDto, { url: 'https://x.y/z' })).errors
    ).toHaveLength(0);
    expect(
      (
        await read(SaveInspirationDto, {
          url: 'https://x.y/z',
          note: 'idea',
          channelIds: ['a', 'b'],
        })
      ).errors
    ).toHaveLength(0);
  });

  it.each([
    ['a note that is too long', { note: 'x'.repeat(2001) }],
    ['a note that is no text', { note: 5 }],
    ['channels that are no list', { channelIds: 'a' }],
    ['a channel that is no text', { channelIds: [1] }],
    ['too many channels', { channelIds: Array(101).fill('a') }],
  ])('refuses %s', async (_name, extra) => {
    expect(
      (await read(SaveInspirationDto, { url: 'https://x.y/z', ...extra }))
        .errors
    ).not.toHaveLength(0);
  });
});

describe('UpdateInspirationDto', () => {
  it('leaves out what it does not name', async () => {
    const { value, errors } = await read(UpdateInspirationDto, {
      used: true,
    });

    expect(errors).toHaveLength(0);
    expect(value.note).toBeUndefined();
    expect(value.channelIds).toBeUndefined();
  });

  it('takes an empty or null note to clear it, and an empty channel list', async () => {
    for (const body of [
      { note: '' },
      { note: null },
      { channelIds: [] },
      { used: false },
    ]) {
      expect((await read(UpdateInspirationDto, body)).errors).toHaveLength(0);
    }
  });

  it.each([
    ['a used that is no boolean', { used: 'yes' }],
    ['a note that is no text', { note: 5 }],
    ['a channel that is no text', { channelIds: [null] }],
  ])('refuses %s', async (_name, body) => {
    expect((await read(UpdateInspirationDto, body)).errors).not.toHaveLength(0);
  });
});
