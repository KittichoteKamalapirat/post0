import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { POST0_ASSISTANTS } from '@post0/frontend/components/post0-site/post0-assistants';
import {
  POST0_COMPARISONS,
  post0ComparisonLogo,
} from '@post0/frontend/components/post0-site/post0-comparisons';
import {
  POST0_HANDLE_RULES,
  POST0_TOOLS,
} from '@post0/frontend/components/post0-site/post0-tools';
import {
  buildYouTubeTags,
  youTubeTagsLength,
} from '@post0/frontend/components/post0-site/youtube-tag-generator';
import {
  buildPost0ChannelNames,
  buildPost0Handles,
  post0HandleProblems,
} from '@post0/frontend/components/post0-site/post0-handle-generator';
import { buildInstagramBios } from '@post0/frontend/components/post0-site/instagram-bio-generator';
import {
  toPlain,
  toStyle,
} from '@post0/frontend/components/post0-site/linkedin-text-formatter';

const appDir = join(__dirname, '../../app/(app)');
const publicDir = join(__dirname, '../../../public');

describe('assistant guides', () => {
  it('has unique, URL-safe slugs with setup steps', () => {
    const slugs = POST0_ASSISTANTS.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const item of POST0_ASSISTANTS) {
      expect(item.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(item.steps.length).toBeGreaterThan(0);
      expect(item.prompts.length).toBeGreaterThan(0);
    }
  });
});

describe('free tools', () => {
  it('has a page for every listed tool', () => {
    for (const tool of POST0_TOOLS) {
      expect(
        existsSync(join(appDir, 'tools', tool.slug, 'page.tsx')),
        tool.slug
      ).toBe(true);
    }
  });
});

describe('LinkedIn text formatter', () => {
  it('styles letters and digits, and clears any style back to plain text', () => {
    const bold = toStyle('Post0 rocks!', 'bold');
    expect(bold).toBe('𝗣𝗼𝘀𝘁𝟬 𝗿𝗼𝗰𝗸𝘀!');
    expect(toPlain(toStyle(bold, 'italic'))).toBe('Post0 rocks!');
  });
});

describe('comparisons', () => {
  it('has an icon for every competitor', () => {
    for (const item of POST0_COMPARISONS) {
      expect(
        existsSync(join(publicDir, post0ComparisonLogo(item.slug))),
        item.slug
      ).toBe(true);
    }
  });
});

describe('YouTube tag generator', () => {
  it('counts commas and quote marks the way YouTube does', () => {
    expect(youTubeTagsLength(['sourdough bread', 'starter'])).toBe(
      15 + 2 + 1 + 7
    );
  });
  it('builds unique tags from the topic and extra words', () => {
    const tags = buildYouTubeTags('Sourdough Bread', 'starter, Starter');
    expect(tags[0]).toBe('sourdough bread');
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags).toContain('sourdough bread starter');
  });
});

describe('Instagram bio generator', () => {
  it('builds distinct bios only once there is something to say', () => {
    expect(
      buildInstagramBios({
        who: '',
        what: '',
        proof: '',
        action: '',
        emoji: true,
      })
    ).toEqual([]);
    const bios = buildInstagramBios({
      who: 'Home cook',
      what: 'quick dinners',
      proof: '',
      action: 'Recipes below',
      emoji: false,
    });
    expect(bios.length).toBeGreaterThan(2);
    expect(new Set(bios).size).toBe(bios.length);
    expect(bios.every((bio) => !/\n\n|^\s|\s$/.test(bio))).toBe(true);
  });
});

describe('handle generators', () => {
  const { tiktok, youtube } = POST0_HANDLE_RULES;
  it('only suggests handles that follow each platform’s rules', () => {
    for (const rules of [tiktok, youtube]) {
      const ideas = buildPost0Handles('Mia Chén', 'baking & cakes', rules);
      expect(ideas).toContain('miachen');
      expect(
        ideas.every((idea) => !post0HandleProblems(idea, rules).length)
      ).toBe(true);
    }
    expect(buildPost0Handles('Mia Chen', '', youtube)).toContain('mia-chen');
    expect(buildPost0Handles('Mia Chen', '', tiktok)).not.toContain('mia-chen');
  });
  it('explains what breaks the rules', () => {
    expect(post0HandleProblems('mia.', tiktok)).toHaveLength(1);
    expect(post0HandleProblems('m', tiktok)).toHaveLength(1);
    expect(post0HandleProblems('mia chen!', tiktok)).toHaveLength(1);
    expect(post0HandleProblems('mia.chen_1', tiktok)).toHaveLength(0);
    expect(post0HandleProblems('_mia', youtube)).toHaveLength(1);
    expect(post0HandleProblems('mi', youtube)).toHaveLength(1);
    expect(post0HandleProblems('mia-chen.1', youtube)).toHaveLength(0);
  });
  it('builds readable channel names', () => {
    expect(buildPost0ChannelNames('mia chen', 'home baking')).toContain(
      'Home Baking with Mia'
    );
  });
});
