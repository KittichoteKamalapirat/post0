import { describe, expect, it } from 'vitest';
import {
  canDeleteCalendarPost,
  canModifyCalendarPost,
  getPublicationRefreshInterval,
  getPublicationStatus,
} from './publication-status';

const now = Date.parse('2026-10-23T06:00:00.000Z');

describe('getPublicationStatus', () => {
  it.each([
    ['DRAFT', 'Draft', 'draft'],
    ['ERROR', 'Failed', 'failed'],
    ['BLOCKED', 'Held', 'blocked'],
    ['PUBLISHED', 'Published', 'published'],
  ] as const)('shows %s posts as %s', (state, label, phase) => {
    expect(
      getPublicationStatus({ state, publishDate: new Date(now) }, now)
    ).toMatchObject({ label, phase });
  });

  it('shows a queued post as Scheduled before its publish time', () => {
    expect(
      getPublicationStatus(
        { state: 'QUEUE', publishDate: new Date(now + 1) },
        now
      )
    ).toMatchObject({ label: 'Scheduled', phase: 'scheduled' });
  });

  it('shows a queued post as Submitted once its publish time arrives', () => {
    expect(
      getPublicationStatus({ state: 'QUEUE', publishDate: new Date(now) }, now)
    ).toMatchObject({ label: 'Submitted', phase: 'submitted' });
  });
});

describe('getPublicationRefreshInterval', () => {
  it('checks a newly submitted post every five seconds', () => {
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            {
              state: 'QUEUE',
              publishDate: new Date(now - 2 * 60 * 1000 + 1),
            },
          ],
        },
        now
      )
    ).toBe(5000);
  });

  it('backs off to fifteen seconds from two through ten minutes', () => {
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            {
              state: 'QUEUE',
              publishDate: new Date(now - 2 * 60 * 1000),
            },
          ],
        },
        now
      )
    ).toBe(15000);
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            {
              state: 'QUEUE',
              publishDate: new Date(now - 10 * 60 * 1000),
            },
          ],
        },
        now
      )
    ).toBe(15000);
  });

  it('backs off to one minute after ten minutes', () => {
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            {
              state: 'QUEUE',
              publishDate: new Date(now - 10 * 60 * 1000 - 1),
            },
          ],
        },
        now
      )
    ).toBe(60000);
  });

  it('wakes at the next scheduled publish time and caps the wait at one hour', () => {
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            { state: 'QUEUE', publishDate: new Date(now + 30000) },
            { state: 'QUEUE', publishDate: new Date(now + 2 * 60 * 60 * 1000) },
          ],
        },
        now
      )
    ).toBe(30000);
    expect(
      getPublicationRefreshInterval(
        {
          posts: [
            { state: 'QUEUE', publishDate: new Date(now + 2 * 60 * 60 * 1000) },
          ],
        },
        now
      )
    ).toBe(60 * 60 * 1000);
  });

  it('recomputes a stale queued record against the current clock', () => {
    const data = {
      posts: [{ state: 'QUEUE' as const, publishDate: new Date(now + 10000) }],
    };

    expect(getPublicationRefreshInterval(data, now)).toBe(10000);
    expect(getPublicationRefreshInterval(data, now + 10001)).toBe(5000);
  });

  it('uses the one-hour baseline when no post is queued', () => {
    expect(
      getPublicationRefreshInterval(
        {
          posts: [{ state: 'PUBLISHED', publishDate: new Date(now) }],
        },
        now
      )
    ).toBe(60 * 60 * 1000);
  });
});

describe('canModifyCalendarPost', () => {
  const scheduled = { creationMethod: 'POST0', state: 'QUEUE', canEditSchedule: true } as const;

  it('allows edits on the owner’s eligible schedule only', () => {
    expect(canModifyCalendarPost(scheduled)).toBe(true);
    expect(canModifyCalendarPost({ ...scheduled, canEditSchedule: false })).toBe(false);
    expect(canModifyCalendarPost({ ...scheduled, intervalInDays: 1 })).toBe(false);
  });

  it.each(['ERROR', 'BLOCKED', 'PUBLISHED', 'DRAFT'] as const)(
    'keeps %s mobile rows read-only even if a stale edit flag remains',
    (state) => expect(canModifyCalendarPost({ ...scheduled, state })).toBe(false)
  );

  it('keeps retry and delete for failed web posts', () => {
    expect(canModifyCalendarPost({ creationMethod: 'WEB', state: 'ERROR' })).toBe(true);
  });
});

describe('canDeleteCalendarPost', () => {
  const mobile = { creationMethod: 'POST0', canEditSchedule: false } as const;

  it.each(['ERROR', 'PUBLISHED'] as const)(
    'lets a finished (%s) iPhone post be deleted',
    (state) => expect(canDeleteCalendarPost({ ...mobile, state })).toBe(true)
  );

  it.each(['QUEUE', 'BLOCKED', 'DRAFT'] as const)(
    'leaves a %s iPhone post to its batch',
    (state) => expect(canDeleteCalendarPost({ ...mobile, state })).toBe(false)
  );

  it('leaves repeating iPhone posts alone', () => {
    expect(canDeleteCalendarPost({ ...mobile, state: 'PUBLISHED', intervalInDays: 7 })).toBe(false);
  });

  it('still allows what can be modified', () => {
    expect(canDeleteCalendarPost({ creationMethod: 'WEB', state: 'QUEUE' })).toBe(true);
    expect(canDeleteCalendarPost({ ...mobile, state: 'QUEUE', canEditSchedule: true })).toBe(true);
  });
});
