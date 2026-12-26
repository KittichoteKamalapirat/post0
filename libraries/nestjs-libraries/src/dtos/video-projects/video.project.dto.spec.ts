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
      lines: ['Cook tonight 🍳', '1. วางลิงก์ 🇹🇭', '菜谱 👩🏽‍🍳 来了', 'Piiman™ 1️⃣'],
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

  it('refuses a format that is not ready yet', async () => {
    expect((await read({ format: 'tips' })).wrong).toEqual(['format']);
  });
});
