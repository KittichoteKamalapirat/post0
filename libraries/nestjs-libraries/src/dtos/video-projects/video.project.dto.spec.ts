import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MakeVideoDto, withoutEmojis } from './video.project.dto';

// as the global ValidationPipe({ transform: true }) reads a request
const read = async (change: object) => {
  const value = plainToInstance(MakeVideoDto, {
    format: 'hook',
    idea: 'Turn a reel into a recipe',
    openings: ['One', 'Two', 'Three'],
    lines: ['One', 'Paste a link', 'Get a recipe', 'Try it'],
    caption: 'Paste a link and cook.',
    captionStyle: 'box',
    recordingId: 'recording',
    ...change,
  });
  return {
    value,
    wrong: (await validate(value)).map((error) => error.property),
  };
};

describe('MakeVideoDto', () => {
  it('accepts a full script', async () => {
    expect((await read({})).wrong).toEqual([]);
    expect((await read({ format: 'compare' })).wrong).toEqual([]);
  });

  it('takes emojis out of the lines and keeps the letters around them', async () => {
    const { value, wrong } = await read({
      lines: [
        'Cook tonight 🍳',
        '1. วางลิงก์ 🇹🇭',
        '菜谱 👩🏽‍🍳 来了',
        'Piiman™ 1️⃣',
      ],
    });

    expect(wrong).toEqual([]);
    expect(value.lines).toEqual([
      'Cook tonight ',
      '1. วางลิงก์ ',
      '菜谱  来了',
      'Piiman™ 1',
    ]);
  });

  it('keeps the joiner that other scripts write between letters', () => {
    expect(withoutEmojis('ක්\u200dෂ')).toBe('ක්\u200dෂ');
  });

  it.each([
    ['a scene without words', { lines: ['One', '  ', 'Three', 'Four'] }],
    ['a scene with only an emoji', { lines: ['One', '🍳', 'Three', 'Four'] }],
    ['a missing scene', { lines: ['One', 'Two', 'Three'] }],
    ['a line that is too long', { lines: ['a'.repeat(91), 'b', 'c', 'd'] }],
    ['lines that are not a list', { lines: 'One' }],
  ])('refuses %s', async (_name, change) => {
    expect((await read(change)).wrong).toEqual(['lines']);
  });

  it('needs a recording for a video and none for slides', async () => {
    const none = { recordingId: undefined as string | undefined };
    expect((await read(none)).wrong).toEqual(['recordingId']);
    expect((await read({ ...none, format: 'tips' })).wrong).toEqual([]);
    expect((await read({ ...none, format: 'unknown' })).wrong).toContain(
      'recordingId'
    );
  });

  it('takes one picture for each slide at most', async () => {
    const pictures = ['one', '', '', 'four'];
    const slides = { format: 'tips', pictures };
    expect((await read(slides)).wrong).toEqual([]);
    expect(
      (await read({ ...slides, pictures: [...pictures, 'five'] })).wrong
    ).toEqual(['pictures']);
    expect(
      (await read({ ...slides, pictures: [{ id: 'one' }] })).wrong
    ).toEqual(['pictures']);
  });

  describe('a ranking', () => {
    const things = Array.from({ length: 12 }, (_value, cell) => ({
      name: `Thing ${cell}`,
      shows: 'a pan',
      cell,
    }));
    const list = { rows: ['Best 🍳', 'Fine', 'Never'], things, ending: '' };
    const topic = { lines: ['Ranked', 'Dinner habits'], caption: '', list };
    const ranking = {
      format: 'ranking',
      recordingId: undefined as string | undefined,
      openings: [] as string[],
      ...topic,
      topics: [topic, { ...topic, pictures: ['sheet', ''] }],
      topic: 1,
    };

    it('is two lines and a full list', async () => {
      const { value, wrong } = await read(ranking);
      expect(wrong).toEqual([]);
      expect(value.list!.rows[0]).toBe('Best ');
    });

    it.each([
      ['four lines', 'lines', { lines: ['1', '2', '3', '4'] }],
      ['no list', 'list', { list: undefined }],
      [
        'a thing too few',
        'list',
        { list: { ...list, things: things.slice(1) } },
      ],
      [
        'a thing without a name',
        'list',
        {
          list: {
            ...list,
            things: [{ ...things[0], name: ' ' }, ...things.slice(1)],
          },
        },
      ],
      [
        'a picture outside the sheet',
        'list',
        {
          list: {
            ...list,
            things: [{ ...things[0], cell: 12 }, ...things.slice(1)],
          },
        },
      ],
      [
        'a topic without a list',
        'topics',
        { topics: [{ ...topic, list: undefined }] },
      ],
      ['more than five topics', 'topics', { topics: Array(6).fill(topic) }],
    ])('refuses %s', async (_name, property, change) => {
      expect((await read({ ...ranking, ...change })).wrong).toEqual([property]);
    });
  });

  it('refuses a format that is not ready yet', async () => {
    expect((await read({ format: 'film' })).wrong).toEqual(['format']);
  });
});
