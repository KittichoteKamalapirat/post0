import { describe, expect, it } from 'vitest';
import {
  deriveFollowUpPolicy,
  projectFollowUpValues,
} from './follow-up-policy';

describe('deriveFollowUpPolicy', () => {
  it('disables follow-ups when TikTok is the only destination', () => {
    expect(deriveFollowUpPolicy([{ name: 'TikTok', comments: false }])).toEqual(
      {
        comments: false,
        unsupportedNames: ['TikTok'],
      }
    );
  });

  it('enables follow-ups when the destination supports them', () => {
    expect(
      deriveFollowUpPolicy([{ name: 'Facebook', comments: true }])
    ).toEqual({
      comments: true,
      unsupportedNames: [],
    });
  });

  it('keeps mixed follow-ups enabled and excludes TikTok', () => {
    expect(
      deriveFollowUpPolicy([
        { name: 'TikTok', comments: false },
        { name: 'Facebook', comments: true },
      ])
    ).toEqual({
      comments: true,
      unsupportedNames: ['TikTok'],
    });
  });

  it('lists an unsupported platform once when several accounts use it', () => {
    expect(
      deriveFollowUpPolicy([
        { name: 'TikTok', comments: false },
        { name: 'TikTok', comments: false },
        { name: 'Facebook', comments: true },
      ])
    ).toEqual({
      comments: true,
      unsupportedNames: ['TikTok'],
    });
  });

  it('uses no-media when any capable destination disallows follow-up media', () => {
    expect(
      deriveFollowUpPolicy([
        { name: 'Facebook', comments: true },
        { name: 'Instagram', comments: 'no-media' },
      ])
    ).toEqual({
      comments: 'no-media',
      unsupportedNames: [],
    });
  });
});

describe('projectFollowUpValues', () => {
  it('keeps only the main post for a destination without follow-ups', () => {
    const values = [{ content: 'main post' }, { content: 'follow-up' }];

    expect(projectFollowUpValues(values, false)).toEqual([
      { content: 'main post' },
    ]);
    expect(projectFollowUpValues(values, true)).toEqual(values);
  });
});
