import { keyBelongsToOrg, mediaKeyFromUrl, newMediaKey } from './media.key';

describe('media keys', () => {
  it('groups new files by organization', () => {
    expect(newMediaKey('.jpg', 'org-1')).toMatch(/^orgs\/org-1\/[0-9a-f-]{36}\.jpg$/);
  });

  it('never repeats a key', () => {
    expect(newMediaKey('png', 'org-1')).not.toEqual(newMediaKey('png', 'org-1'));
  });

  it('keeps files with no organization out of organization folders', () => {
    expect(newMediaKey('png')).toMatch(/^shared\//);
  });

  it('recognises only keys inside the organization', () => {
    const key = newMediaKey('png', 'org-1');
    expect(keyBelongsToOrg(key, 'org-1')).toBe(true);
    expect(keyBelongsToOrg(key, 'org-2')).toBe(false);
    expect(keyBelongsToOrg('orgs/org-1/../org-2/a.png', 'org-1')).toBe(false);
    expect(keyBelongsToOrg(undefined, 'org-1')).toBe(false);
  });

  it('reads the whole key from a media URL', () => {
    expect(mediaKeyFromUrl('https://media.post0.ai/orgs/org-1/a.png')).toEqual('orgs/org-1/a.png');
    expect(mediaKeyFromUrl('https://media.post0.ai/legacy.png')).toEqual('legacy.png');
  });
});
