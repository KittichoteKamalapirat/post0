import type { useLaunchStore } from './store';

type Composer = ReturnType<typeof useLaunchStore.getState>;

// Ignore generated editor IDs and collapse an empty paragraph after deleting text.
function entries(values: Composer['global']) {
  return values.map(({ content, media, delay }) => ({
    content: /^<p>(?:<br\s*\/?>)?<\/p>$/i.test(content) ? '' : content || '',
    media: media || [],
    delay: delay || 0,
  }));
}

export function editorSnapshot(state: Composer) {
  return JSON.stringify({
    date: state.date.valueOf(),
    repeater: state.repeater,
    tags: state.tags,
    global: entries(state.global),
    channels: state.selectedIntegrations
      .map(({ integration }) => integration.id)
      .sort()
      .map((id) => {
        const override = state.internal.find(
          (item) => item.integration.id === id
        );
        return {
          id,
          date: state.channelDates[id]?.valueOf(),
          values: override && entries(override.integrationValue),
        };
      }),
  });
}

export function hasEditorChanges(state: Composer, initial: string) {
  return (
    editorSnapshot(state) !== initial ||
    state.selectedIntegrations.some(
      ({ integration }) => state.channelState[integration.id]?.dirty
    )
  );
}

// Only the original destination may update this row. The composer also assigns
// temporary IDs to brand-new items, so the presence of an ID alone isn't enough.
export function postVersion(
  groups: {
    integration: string;
    posts: { id: string; updatedAt: Date | string }[];
  }[],
  channel: string,
  id: string,
  republish: boolean
) {
  if (!id || republish) return {};
  const original = groups
    .find((group) => group.integration === channel)
    ?.posts.find((post) => post.id === id);
  return original?.updatedAt ? { expectedUpdatedAt: original.updatedAt } : {};
}
