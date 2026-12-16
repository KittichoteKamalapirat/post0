'use client';

import { useState, type ReactNode } from 'react';
import { Menu } from '@mantine/core';
import { FolderPlus, MoreHorizontal, Plus, RefreshCw } from 'lucide-react';
import { useRefreshChannels } from './channel-refresh';
import useSWR from 'swr';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useUser } from '../layout/user.context';
import { useToaster } from '@post0/react/toaster/toaster';
import { PlatformIcon } from '../ui/platform.icon.component';
import { useCalendar, type Integrations } from './calendar.context';
import ImageWithFallback from '@post0/react/helpers/image.with.fallback';
import { useDrop } from 'react-dnd';

export type ChannelGroup = { id: string; name: string; ids: string[] };
type Snapshot = {
  organizationId: string;
  revision: number;
  groups: ChannelGroup[];
};
const path = '/integrations/channel-groups';

export function useChannelGroups() {
  const user = useUser();
  const fetch = useFetch();
  const org = user?.orgId;
  const request = async (body?: Snapshot): Promise<Snapshot> => {
    const res = await fetch(
      path,
      body
        ? { method: 'PUT', body: JSON.stringify(body) }
        : { cache: 'no-store' }
    );
    if (!res.ok) throw new Error('Could not load or save groups.');
    const data = await res.json();
    if (data.organizationId !== org || !Array.isArray(data.groups))
      throw new Error('Workspace changed.');
    return data;
  };
  const { data, mutate, error } = useSWR(
    org ? [path, org, user.id] : null,
    () => request()
  );
  async function save(snapshot: Snapshot, groups: ChannelGroup[]) {
    try {
      const saved = await request({ ...snapshot, groups });
      await mutate(saved, { revalidate: false });
    } catch (err) {
      await mutate();
      throw err;
    }
  }
  return { data, save, error, reload: () => mutate() };
}

type Row = Integrations;
type RenderRows = (id: string, rows: Row[]) => ReactNode;
function GroupSection({
  group,
  rows,
  edit,
  move,
  children,
}: {
  group: ChannelGroup;
  rows: Row[];
  edit: () => void;
  move: (id: string, from: string, to: string) => void;
  children: ReactNode;
}) {
  const { selectedChannels, setSelectedChannels } = useCalendar();
  const key = 'post0.group.open.' + group.id;
  const [open, setOpen] = useState(() => localStorage.getItem(key) === '1');
  const [{ over }, drop] = useDrop(
    () => ({
      accept: 'menu',
      canDrop: (item: { id: string; groupId: string }) =>
        !group.ids.includes(item.id),
      drop: (item, monitor) => {
        if (!monitor.didDrop()) move(item.id, item.groupId, group.id);
      },
      collect: (monitor) => ({ over: monitor.isOver() && monitor.canDrop() }),
    }),
    [group, move]
  );
  const active =
    selectedChannels?.length === rows.length &&
    rows.every((r) => selectedChannels.includes(r.id));
  const cover = rows.find((r) => r.id === group.ids[0]) ?? rows[0];
  const platforms = [...new Set(rows.map((row) => row.identifier))];
  return (
    <section
      ref={(el) => {
        drop(el);
      }}
      className={over ? 'bg-post0-fill rounded-xl' : ''}
    >
      <div
        className={
          'flex items-center rounded-xl py-2 ' +
          (active ? 'bg-post0-fill-strong' : 'hover:bg-post0-hover')
        }
      >
        <button
          type="button"
          aria-label={'Expand or collapse ' + group.name}
          aria-expanded={open}
          className="w-6 py-3 text-lg"
          onClick={() => {
            localStorage.setItem(key, open ? '0' : '1');
            setOpen(!open);
          }}
        >
          {open ? '⌄' : '›'}
        </button>
        <button
          type="button"
          aria-pressed={active}
          className="flex flex-1 items-center gap-2 min-w-0 text-start"
          onClick={() =>
            setSelectedChannels(active ? null : rows.map((r) => r.id))
          }
        >
          <ImageWithFallback
            src={cover.picture || '/no-picture.jpg'}
            fallbackSrc="/no-picture.jpg"
            alt=""
            width={36}
            height={36}
            className="rounded-full object-cover shrink-0 w-9 h-9"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-sm">
              {group.name}
            </span>
            <span className="mt-2 flex items-center flex-wrap gap-2 text-xs">
              {platforms.slice(0, 3).map((p) => (
                <PlatformIcon key={p} identifier={p} size={29} />
              ))}
              {platforms.length > 3 && '+' + (platforms.length - 3)}
            </span>
            {rows.some(
              (r) => r.refreshNeeded || r.inBetweenSteps || r.disabled
            ) && (
              <span className="text-xs text-amber-800">Needs attention</span>
            )}
          </span>
        </button>
        <button
          type="button"
          className="px-2 py-3"
          aria-label={'Edit ' + group.name}
          onClick={edit}
        >
          •••
        </button>
      </div>
      {open && (
        <div className="ms-3 ps-1 border-s border-post0-line">{children}</div>
      )}
    </section>
  );
}

type SidebarActions = { addChannel: () => void; label: string };

function ChannelFooter({
  refresh,
  sidebar,
  createGroup,
}: {
  refresh: ReturnType<typeof useRefreshChannels>;
  sidebar: SidebarActions;
  createGroup?: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 pt-1 text-sm">
      <button
        type="button"
        onClick={sidebar.addChannel}
        className="flex h-10 flex-1 items-center gap-2 rounded-xl px-[10px] font-semibold hover:bg-post0-fill focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        <Plus size={18} aria-hidden />
        {sidebar.label}
      </button>
      {(createGroup || refresh.supported) && (
        <Menu
          withinPortal
          position="top-end"
          width={212}
          radius={12}
          shadow="md"
          zIndex={210}
          styles={{
            dropdown: { borderColor: 'var(--post0-line)', padding: 5 },
            item: {
              borderRadius: 8,
              color: 'var(--post0-ink)',
              '&[data-hovered]': { background: 'var(--post0-fill)' },
            },
          }}
        >
          <Menu.Target>
            <button
              type="button"
              aria-label="Channel actions"
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-post0-fill focus-visible:ring-2 focus-visible:ring-post0-ink"
            >
              {refresh.busy ? (
                <RefreshCw size={16} className="animate-spin" aria-hidden />
              ) : (
                <MoreHorizontal size={18} aria-hidden />
              )}
            </button>
          </Menu.Target>
          <Menu.Dropdown>
            {createGroup && (
              <Menu.Item icon={<FolderPlus size={16} />} onClick={createGroup}>
                Create group
              </Menu.Item>
            )}
            {refresh.supported && (
              <Menu.Item
                icon={<RefreshCw size={16} />}
                disabled={refresh.disabled}
                onClick={refresh.refreshAll}
              >
                {refresh.busy ? 'Refreshing…' : 'Refresh all channels'}
              </Menu.Item>
            )}
          </Menu.Dropdown>
        </Menu>
      )}
    </div>
  );
}

export function GroupedChannels({
  rows,
  renderRows,
  sidebar,
}: {
  sidebar?: SidebarActions;
  rows: Row[];
  renderRows: RenderRows;
}) {
  const { data, save, error, reload } = useChannelGroups();
  const { setSelectedChannels } = useCalendar();
  const toast = useToaster();
  const [editing, setEditing] = useState<{
    snapshot: Snapshot;
    group: ChannelGroup;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const groups = data?.groups ?? [];
  const free = rows.filter((r) => !groups.some((g) => g.ids.includes(r.id)));
  async function commit(snapshot: Snapshot, next: ChannelGroup[]) {
    if (busy) return;
    setBusy(true);
    try {
      await save(snapshot, next);
      setEditing(null);
      setSelectedChannels(null);
    } catch {
      setEditing(null);
      toast.show(
        'Groups could not be saved. Check the latest groups and try again.',
        'warning'
      );
    } finally {
      setBusy(false);
    }
  }
  function move(id: string, from: string, to: string) {
    if (!data) return;
    const source = groups.find((g) => g.id === from);
    if (
      source?.ids.length === 1 &&
      !confirm('Moving the last channel will remove this group. Continue?')
    )
      return;
    void commit(
      data,
      groups
        .map((g) =>
          g.id === from
            ? { ...g, ids: g.ids.filter((x) => x !== id) }
            : g.id === to
            ? { ...g, ids: [...g.ids, id] }
            : g
        )
        .filter((g) => g.ids.length)
    );
  }
  const [{ over }, drop] = useDrop(
    () => ({
      accept: 'menu',
      canDrop: (item: { id: string; groupId: string }) => !!item.groupId,
      drop: (item, monitor) => {
        if (!monitor.didDrop()) move(item.id, item.groupId, '');
      },
      collect: (monitor) => ({ over: monitor.isOver() && monitor.canDrop() }),
    }),
    [data, busy]
  );
  const refresh = useRefreshChannels(sidebar ? rows : []);
  const scrollClass = sidebar
    ? 'min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]'
    : '';
  if (editing) {
    const { snapshot, group } = editing;
    const existing = snapshot.groups.some((g) => g.id === group.id);
    const update = (change: Partial<ChannelGroup>) =>
      setEditing({ snapshot, group: { ...group, ...change } });
    return (
      <div
        className={`p-2 flex flex-col gap-3 text-sm [&>*]:shrink-0 ${scrollClass}`}
      >
        <strong>{existing ? 'Edit group' : 'Create group'}</strong>
        <input
          className="w-full p-2 rounded-lg border border-post0-line bg-white"
          autoFocus={!!sidebar}
          placeholder="Group name"
          aria-label="Group name"
          maxLength={60}
          value={group.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <small>
          Shared with this workspace. The first channel supplies the group
          photo.
        </small>
        {group.ids.length > 1 && (
          <label className="flex flex-col gap-1">
            Group photo
            <select
              className="p-2 bg-white rounded-lg border border-post0-line"
              value={group.ids[0]}
              onChange={(event) => {
                const id = event.target.value;
                update({
                  ids: [id, ...group.ids.filter((other) => other !== id)],
                });
              }}
            >
              {group.ids.map((id) => {
                const row = rows.find((r) => r.id === id);
                return (
                  <option value={id} key={id}>
                    {row ? row.name + ' · ' + row.identifier : 'Other channel'}
                  </option>
                );
              })}
            </select>
          </label>
        )}
        <div className="max-h-[38vh] overflow-auto">
          {rows.map((r) => (
            <label
              key={r.id}
              className="flex items-center py-2 gap-2 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={group.ids.includes(r.id)}
                onChange={(e) =>
                  update({
                    ids: e.target.checked
                      ? [...group.ids, r.id]
                      : group.ids.filter((x) => x !== r.id),
                  })
                }
              />
              <span className="flex-1 min-w-0">
                <span className="block truncate">{r.name}</span>
                <small className="block truncate">{r.display}</small>
              </span>
              <PlatformIcon identifier={r.identifier} size={29} />
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <button disabled={busy} onClick={() => setEditing(null)}>
            Cancel
          </button>
          <button
            className="rounded-full bg-post0-ink text-white px-4 py-2 disabled:opacity-40"
            disabled={busy || !group.name.trim() || !group.ids.length}
            onClick={() =>
              commit(
                snapshot,
                existing
                  ? snapshot.groups.map((g) => (g.id === group.id ? group : g))
                  : [...snapshot.groups, group]
              )
            }
          >
            Save group
          </button>
        </div>
        {existing && (
          <button
            disabled={busy}
            className="text-red-700 py-2"
            onClick={() => {
              if (confirm('Delete this group? Channels will stay connected.'))
                void commit(
                  snapshot,
                  snapshot.groups.filter((g) => g.id !== group.id)
                );
            }}
          >
            Delete group
          </button>
        )}
      </div>
    );
  }
  const createGroup =
    data && !busy
      ? () =>
          setEditing({
            snapshot: data,
            group: { id: crypto.randomUUID(), name: '', ids: [] },
          })
      : undefined;
  const list = (
    <>
      {!sidebar && data && (
        <div className="flex justify-between items-center px-2 text-sm">
          <strong>{groups.length ? 'Groups' : 'Channels'}</strong>
          <button disabled={busy} className="py-2" onClick={createGroup}>
            ＋ {groups.length ? 'New group' : 'Create group'}
          </button>
        </div>
      )}
      {error && <button onClick={() => reload()}>Retry loading groups</button>}
      {groups.map((group) => {
        const members = rows.filter((r) => group.ids.includes(r.id));
        return (
          members.length > 0 && (
            <GroupSection
              key={group.id}
              group={group}
              rows={members}
              edit={() => setEditing({ snapshot: data!, group })}
              move={move}
            >
              {renderRows(group.id, members)}
            </GroupSection>
          )
        );
      })}
      <div
        ref={(el) => {
          drop(el);
        }}
        className={over ? 'rounded-xl bg-post0-fill' : ''}
      >
        {!!groups.length && (
          <div className="px-2 py-3 text-xs font-semibold text-post0-muted">
            {free.length ? 'Ungrouped' : 'Drop here to ungroup'}
          </div>
        )}
        {!!free.length && renderRows('', free)}
      </div>
    </>
  );
  if (!sidebar) return list;
  return (
    <>
      <div className={scrollClass}>{list}</div>
      <ChannelFooter
        refresh={refresh}
        sidebar={sidebar}
        createGroup={createGroup}
      />
    </>
  );
}

export function GroupPicks({
  available,
  selected,
  locked,
  toggle,
}: {
  available: Integrations[];
  selected: string[];
  locked: boolean;
  toggle: (item: Integrations) => void;
}) {
  const { data } = useChannelGroups();
  const [notice, setNotice] = useState('');
  if (!data?.groups.length) return null;
  return (
    <div className="flex flex-wrap gap-2 mb-3">
      {data.groups.map((group) => {
        const members = available.filter(
          (i) =>
            group.ids.includes(i.id) &&
            !i.refreshNeeded &&
            !i.disabled &&
            !i.inBetweenSteps
        );
        const full =
          members.length > 0 && members.every((i) => selected.includes(i.id));
        const changes = members.filter((i) => selected.includes(i.id) === full);
        return (
          <button
            type="button"
            key={group.id}
            disabled={locked || !members.length}
            aria-pressed={full}
            className="max-w-full truncate rounded-full border border-post0-line px-3 py-2 text-sm aria-pressed:bg-post0-ink aria-pressed:text-white disabled:opacity-50"
            onClick={() => {
              if (!full && selected.length + changes.length > 10) {
                setNotice(
                  'Choose up to 10 channels per post. Clear some channels before adding this group.'
                );
                return;
              }
              setNotice('');
              changes.forEach((item) => toggle(item));
            }}
          >
            {group.name} ·{' '}
            {members.length === group.ids.length
              ? members.length
              : members.length + ' of ' + group.ids.length + ' available'}
          </button>
        );
      })}
      {!!selected.length && (
        <button
          type="button"
          disabled={locked}
          className="text-sm px-2"
          onClick={() => {
            setNotice('');
            available
              .filter((i) => selected.includes(i.id))
              .forEach((item) => toggle(item));
          }}
        >
          Clear all
        </button>
      )}
      {notice && (
        <p role="status" className="text-sm text-amber-800">
          {notice}
        </p>
      )}
    </div>
  );
}
