import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GetMatchesDto, SaveListenerDto, UpdateMatchDto } from './listener.dto';

// as the global ValidationPipe({ transform: true }) reads a request
const read = async <T extends object>(type: new () => T, plain: object) => {
  const value = plainToInstance(type, plain);
  return { value, errors: await validate(value) };
};

const body = {
  name: 'Home cooks',
  description: 'People stuck on what to cook on weeknights.',
  questions: ['how do I plan meals for a week'],
  active: true,
};

describe('SaveListenerDto', () => {
  it('trims what was typed', async () => {
    const { value, errors } = await read(SaveListenerDto, {
      ...body,
      name: '  Home cooks ',
      questions: ['  dinner ideas  '],
    });

    expect(errors).toHaveLength(0);
    expect(value).toMatchObject({
      name: 'Home cooks',
      questions: ['dinner ideas'],
    });
  });

  it.each([
    ['a blank name', { name: '   ' }],
    ['a name that is too long', { name: 'x'.repeat(101) }],
    ['a description that says too little', { description: 'dinner' }],
    ['a description that is too long', { description: 'x'.repeat(1001) }],
    ['no question', { questions: [] as string[] }],
    ['a sixth question', { questions: Array(6).fill('dinner ideas') }],
    ['a blank question', { questions: ['  '] }],
    ['a question that is too long', { questions: ['x'.repeat(201)] }],
    ['questions that are no list', { questions: 'dinner ideas' }],
    ['a NUL in the name', { name: 'Home\u0000cooks' }],
    [
      'a NUL in the description',
      { description: 'People\u0000stuck on dinner' },
    ],
    ['a NUL in a question', { questions: ['dinner\u0000ideas'] }],
    ['half an emoji in the name', { name: 'Cooks \uD83D' }],
    ['no word on whether it is on', { active: undefined }],
  ])('refuses %s', async (_name, change) => {
    expect(
      (await read(SaveListenerDto, { ...body, ...change })).errors
    ).not.toHaveLength(0);
  });
});

describe('SaveListenerDto with an emoji', () => {
  it('takes a whole one', async () => {
    const { errors } = await read(SaveListenerDto, {
      ...body,
      name: 'Cooks \u{1F373}',
    });

    expect(errors).toHaveLength(0);
  });
});

describe('GetMatchesDto', () => {
  it('starts at the first page and reads the query string', async () => {
    expect((await read(GetMatchesDto, {})).value.page).toBe(1);

    const { value, errors } = await read(GetMatchesDto, {
      page: '2',
      listenerId: 'l1',
    });
    expect(errors).toHaveLength(0);
    expect(value).toMatchObject({ page: 2, listenerId: 'l1' });
  });

  it('refuses a listener id the database cannot read', async () => {
    expect(
      (await read(GetMatchesDto, { listenerId: 'l\u00001' })).errors
    ).not.toHaveLength(0);
  });

  it('refuses a page below the first', async () => {
    expect((await read(GetMatchesDto, { page: '0' })).errors).not.toHaveLength(
      0
    );
  });
});

describe('UpdateMatchDto', () => {
  it('takes either mark, as booleans', async () => {
    expect((await read(UpdateMatchDto, { used: true })).errors).toHaveLength(0);
    expect(
      (await read(UpdateMatchDto, { dismissed: 'yes' })).errors
    ).not.toHaveLength(0);
  });
});
