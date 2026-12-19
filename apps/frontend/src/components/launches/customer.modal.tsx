'use client';

import { useState } from 'react';
import { useModals } from '../layout/new-modal';
import { useChannelGroups } from './channel-groups';

export function CustomerModal({
  integration,
  onClose,
}: {
  integration: { id: string };
  onClose: () => void;
}) {
  const { data, save, error, reload } = useChannelGroups();
  const modal = useModals();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!data)
    return error ? (
      <button onClick={() => reload()}>Retry loading groups</button>
    ) : (
      <span>Loading groups…</span>
    );
  const toggle = async (id?: string) => {
    if (busy) return;
    const target = data.groups.find((g) => g.id === id);
    if (
      target?.ids.length === 1 &&
      target.ids.includes(integration.id) &&
      !confirm('Remove the last channel and delete this group?')
    )
      return;
    const next = target
      ? data.groups
          .map((g) =>
            g.id !== id
              ? g
              : {
                  ...g,
                  ids: g.ids.includes(integration.id)
                    ? g.ids.filter((x) => x !== integration.id)
                    : [...g.ids, integration.id],
                }
          )
          .filter((g) => g.ids.length)
      : [
          ...data.groups,
          { id: crypto.randomUUID(), name: name.trim(), ids: [integration.id] },
        ];
    setBusy(true);
    try {
      await save(data, next);
      modal.closeAll();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      {data.groups.map((g) => (
        <button
          key={g.id}
          disabled={busy}
          className="flex justify-between py-2"
          onClick={() => toggle(g.id)}
        >
          <span className="truncate">{g.name}</span>
          <span>{g.ids.includes(integration.id) ? 'Remove' : 'Add'}</span>
        </button>
      ))}
      <input
        value={name}
        aria-label="New group name"
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
        placeholder="New group name"
        className="rounded-xl border border-post0-line p-3"
      />
      <button
        disabled={busy || !name.trim()}
        className="bg-post0-ink text-white py-3 rounded-full disabled:opacity-50"
        onClick={() => toggle()}
      >
        Create group
      </button>
      {failed && (
        <p role="alert">
          Could not save. Check the latest groups and try again.
        </p>
      )}
    </div>
  );
}
