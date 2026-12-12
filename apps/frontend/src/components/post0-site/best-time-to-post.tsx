'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  POST0_POSTING_WINDOWS,
  type Post0PostingWindow,
} from '@post0/frontend/components/post0-site/post0-tools';

const MINUTE = 60000;
const HOUR = 3600000;

// Offset of a time zone at an instant, in minutes, read with Intl so no
// time zone library is needed on a public page.
const offsetAt = (timeZone: string, timestamp: number) => {
  const parts: Record<string, number> = {};
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  for (const { type, value } of format.formatToParts(timestamp)) {
    parts[type] = +value;
  }
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour % 24,
    parts.minute
  );
  return Math.round((wall - Math.floor(timestamp / MINUTE) * MINUTE) / MINUTE);
};

// The instant of a wall-clock time (a UTC-based timestamp of the date and
// hour) in a time zone.
const wallToInstant = (timeZone: string, wall: number) => {
  const guess = wall - offsetAt(timeZone, wall) * MINUTE;
  return wall - offsetAt(timeZone, guess) * MINUTE;
};

type Slot = { window: Post0PostingWindow; start: number; end: number };
type Day = { key: string; label: string; slots: Slot[] };

// The next seven days in the audience's time zone, starting today, with each
// posting window as real instants.
const buildWeek = (timeZone: string, now: number): Day[] => {
  const offset = offsetAt(timeZone, now);
  const today = new Date(now + offset * MINUTE);
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  return Array.from({ length: 7 }, (_, index) => {
    const date = Date.UTC(
      today.getUTCFullYear(),
      today.getUTCMonth(),
      today.getUTCDate() + index
    );
    const weekday = new Date(date).getUTCDay();
    const windows =
      weekday === 0 || weekday === 6
        ? POST0_POSTING_WINDOWS.weekend
        : POST0_POSTING_WINDOWS.weekday;
    return {
      key: String(date),
      label: label.format(date),
      slots: windows.map((window) => ({
        window,
        start: wallToInstant(timeZone, date + window.startHour * HOUR),
        end: wallToInstant(timeZone, date + window.endHour * HOUR),
      })),
    };
  });
};

const timeZones = (current: string) => {
  const supported =
    (
      Intl as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.('timeZone') || [];
  return supported.includes(current) ? supported : [current, ...supported];
};

const formatWait = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
};

export const BestTimeToPost = () => {
  const [viewerZone, setViewerZone] = useState('');
  const [audienceZone, setAudienceZone] = useState('');
  const [now, setNow] = useState(0);

  // Time zones and "today" come from the visitor's browser, so they are read
  // after the first render to keep server and client HTML the same.
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    setViewerZone(zone);
    setAudienceZone(zone);
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);

  const zones = useMemo(
    () => (viewerZone ? timeZones(viewerZone) : []),
    [viewerZone]
  );
  const week = useMemo(
    () => (audienceZone && now ? buildWeek(audienceZone, now) : []),
    [audienceZone, now]
  );

  if (!week.length) {
    return (
      <div className="rounded-[8px] border border-[#e5dfd5] bg-white p-5 text-[#625f58]">
        Loading posting times for your time zone…
      </div>
    );
  }

  const sameZone = audienceZone === viewerZone;
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: viewerZone,
    hour: 'numeric',
    minute: '2-digit',
  });
  const dayAndTime = new Intl.DateTimeFormat('en-US', {
    timeZone: viewerZone,
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
  const viewerDay = new Intl.DateTimeFormat('en-US', {
    timeZone: viewerZone,
    weekday: 'short',
  });
  // Show the weekday too when the window falls on another day for the viewer.
  const formatSlot = (slot: Slot, day: Day) =>
    viewerDay.format(slot.start) === day.label.slice(0, 3)
      ? time.format(slot.start)
      : dayAndTime.format(slot.start);

  const upcoming = week
    .flatMap((day) => day.slots.map((slot) => ({ day, slot })))
    .find(({ slot }) => slot.end > now);

  return (
    <div className="grid gap-6">
      <div className="rounded-[8px] border border-[#e5dfd5] bg-white p-5">
        <label
          className="block text-sm font-semibold text-[#151515]"
          htmlFor="audience-zone"
        >
          Where are most of your followers?
        </label>
        <select
          id="audience-zone"
          value={audienceZone}
          onChange={(event) => setAudienceZone(event.target.value)}
          className="mt-2 w-full rounded-[6px] border border-[#d9d4ca] bg-[#fbfaf7] px-4 py-3 text-[#151515] outline-none focus:border-[#151515]"
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <p className="mt-2 text-sm text-[#78716c]">
          Times below are in your time zone ({viewerZone.replace(/_/g, ' ')}).
          {!sameZone && ' They are converted from your followers’ local time.'}
        </p>
      </div>

      {upcoming && (
        <div
          className="rounded-[8px] bg-[#151515] p-5 text-white"
          aria-live="polite"
        >
          <p className="text-sm text-[#d9d4ca]">
            {upcoming.slot.start <= now
              ? 'Good time to post right now'
              : 'Next good time to post'}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {formatSlot(upcoming.slot, upcoming.day)}
            {upcoming.slot.start > now && (
              <span className="text-lg font-normal text-[#d9d4ca]">
                {' '}
                (in {formatWait(upcoming.slot.start - now)})
              </span>
            )}
          </p>
          <p className="mt-1 text-sm text-[#d9d4ca]">
            {upcoming.slot.window.label} for your followers, until{' '}
            {time.format(upcoming.slot.end)} your time.
          </p>
        </div>
      )}

      <div className="overflow-x-auto rounded-[8px] border border-[#e5dfd5] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-[#e5dfd5] bg-[#f4f1ea]">
              <th scope="col" className="px-4 py-3 font-semibold">
                {sameZone ? 'Day' : 'Followers’ day'}
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Post at (your time)
              </th>
            </tr>
          </thead>
          <tbody>
            {week.map((day, index) => (
              <tr
                key={day.key}
                className="flex flex-col border-b border-[#efeae2] last:border-0 sm:table-row"
              >
                <th
                  scope="row"
                  className="px-4 pb-1 pt-3 font-semibold sm:py-3 sm:align-middle"
                >
                  {index === 0 ? `Today, ${day.label}` : day.label}
                </th>
                <td className="px-4 pb-3 pt-0 text-[#3f3b35] sm:py-3 sm:align-middle">
                  <div className="flex flex-wrap gap-2">
                    {day.slots.map((slot) => (
                      <span
                        key={slot.start}
                        title={slot.window.label}
                        className={`rounded-full px-3 py-1 ${
                          slot.end <= now
                            ? 'bg-[#f4f1ea] text-[#78716c] line-through'
                            : 'bg-[#f4f1ea] text-[#151515]'
                        }`}
                      >
                        {formatSlot(slot, day)}
                        {slot.end <= now && (
                          <span className="sr-only"> (passed)</span>
                        )}
                      </span>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
