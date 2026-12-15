import { channelName } from './channel-name';

const handle = '0349a2hn6st5pcs0hi87umm1k7u04u';
const pinterest = {
  providerIdentifier: 'pinterest',
  name: handle,
  profile: handle,
};

describe('channel names', () => {
  it('avoids repeating a generated Pinterest handle as a display name', () => {
    expect(channelName(pinterest)).toEqual({
      name: 'Pinterest',
      originalName: 'Pinterest',
      needsDisplayName: true,
    });
    expect(channelName({ ...pinterest, customName: 'Piiman' })).toEqual({
      name: 'Piiman',
      originalName: 'Pinterest',
      needsDisplayName: false,
    });
  });

  it('keeps real names, readable usernames and other providers unchanged', () => {
    for (const row of [
      { ...pinterest, name: 'Piiman' },
      { ...pinterest, name: 'piiman123', profile: 'piiman123' },
      { ...pinterest, providerIdentifier: 'tiktok' },
    ]) {
      expect(channelName(row)).toEqual({
        name: row.name,
        originalName: row.name,
        needsDisplayName: false,
      });
    }
  });
});
