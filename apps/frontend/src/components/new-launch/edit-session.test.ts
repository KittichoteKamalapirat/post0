import { expect, it } from 'vitest';
import { editorSnapshot, postVersion } from './edit-session';

function fixture() {
  return {
    date: new Date('2027-01-01'),
    channelDates: { ig: new Date('2027-01-01') },
    selectedIntegrations: [{ integration: { id: 'ig' } }],
    global: [{ content: '', media: [] }],
    internal: [
      {
        integration: { id: 'ig' },
        integrationValue: [
          {
            content: '<p>January</p>',
            media: [{ id: 'A', alt: 'First' }, { id: 'B' }],
          },
        ],
      },
    ],
  } as unknown as Parameters<typeof editorSnapshot>[0];
}

it('compares changes to an opened draft, ignoring generated IDs and reverted text', () => {
  const state = fixture();
  const before = editorSnapshot(state);
  const item = state.internal[0].integrationValue[0];
  item.content = 'December';
  expect(editorSnapshot(state)).not.toBe(before);
  item.content = '<p>January</p>';
  state.global[0].id = 'generated';
  state.global[0].content = '<p></p>';
  expect(editorSnapshot(state)).toBe(before);
  item.media.reverse();
  expect(editorSnapshot(state)).not.toBe(before);
  item.media.reverse();
  expect(editorSnapshot(state)).toBe(before);
  delete state.channelDates.ig;
  expect(editorSnapshot(state)).not.toBe(before);
});

it('includes only the original channel and item version when saving an edit', () => {
  const updatedAt = '2026-12-13T03:45:00.000Z';
  const groups = [
    { integration: 'x', posts: [{ id: '1', updatedAt }] },
    { integration: 'ig', posts: [{ id: '2', updatedAt }] },
  ];
  expect(postVersion(groups, 'ig', '2', false)).toEqual({
    expectedUpdatedAt: updatedAt,
  });
  expect(postVersion(groups, 'x', '2', false)).toEqual({});
  expect(postVersion(groups, 'ig', 'new', false)).toEqual({});
  expect(postVersion(groups, 'ig', '2', true)).toEqual({});
});
