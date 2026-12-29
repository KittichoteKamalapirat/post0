// The rank tracking rows the SEO services read and write, kept in memory, for
// the specs that run them
import { omit, sortBy } from 'lodash';
import { waitsForAiEmail } from './seo.repository';

export const rankMemory = ({
  deleted,
  settle,
  aiTrackers = () => [],
}: {
  // the weekly AI checks of a workspace that were not stopped, each with its
  // runs that still owe their email
  aiTrackers?: (org: string) => any[];
  // workspaces that were deleted
  deleted: Set<string>;
  // what becomes of a charge when its row ends
  settle: (id: string, credits: number) => void;
}) => {
  const lookups: any[] = [];
  const trackers: any[] = [];

  const active = (id: string) =>
    trackers.find((t) => t.id === id && !t.deletedAt);
  const owned = (org: string, id: string) =>
    trackers.find(
      (t) => t.id === id && t.organizationId === org && !t.deletedAt
    );
  const live = (t: any) => !t.deletedAt && !deleted.has(t.organizationId);
  // a sweep held to a list of workspaces reads only theirs
  const swept = (row: any, orgs?: string[]) =>
    !orgs || orgs.includes(row.organizationId);
  const ended = (p: any) => p.status === 'done' || p.status === 'failed';
  const changed = (rows: unknown[]) => ({ count: rows.length });
  let made = 0;
  const createLookup = async (organizationId: string, data: any) => {
    const lookup = {
      id: `lookup-${++made}`,
      organizationId,
      status: 'running',
      result: null,
      error: null,
      trackerId: null,
      reportDue: false,
      // rows made in one test are a millisecond apart
      createdAt: new Date(Date.now() + made),
      ...data,
    };
    lookups.push(lookup);
    return { id: lookup.id };
  };
  const end = (org: string, id?: string) => {
    lookups
      .filter(
        (p) =>
          p.organizationId === org && p.trackerId && (!id || p.trackerId === id)
      )
      .forEach((p) => (p.reportDue = false));
    const rows = trackers.filter(
      (t) => t.organizationId === org && !t.deletedAt && (!id || t.id === id)
    );
    rows.forEach((t) => (t.deletedAt = new Date()));
    return changed(rows);
  };
  const link = (org: string, lookupId: string, trackerId: string) => {
    const lookup = lookups.find(
      (p) => p.id === lookupId && p.organizationId === org
    );
    Object.assign(lookup, { trackerId, reportDue: false });
  };

  const repository = {
    createLookup,
    getLookup: async (org: string, id: string) => {
      const found = lookups.find(
        (p) => p.id === id && p.organizationId === org
      );
      return found ? omit(found, 'organizationId') : null;
    },
    getRunningLookups: async (org: string) =>
      lookups
        .filter((p) => p.organizationId === org && p.status === 'running')
        .map(({ id, kind, createdAt }) => ({ id, kind, createdAt })),
    endLookup: async (org: string, id: string, data: any) => {
      const lookup = lookups.find(
        (p) => p.id === id && p.organizationId === org && p.status === 'running'
      );
      if (!lookup) {
        return;
      }
      Object.assign(lookup, data);
      settle(id, data.credits);
    },
    getRankTracker: jest.fn(async (org: string) => {
      const tracker = sortBy(
        trackers.filter((t) => t.organizationId === org && !t.deletedAt),
        (t) => -t.createdAt
      )[0];
      return tracker
        ? {
            ...tracker,
            lookups: sortBy(
              lookups.filter((p) => p.trackerId === tracker.id && ended(p)),
              (p) => -p.createdAt
            )
              .slice(0, 12)
              .map((p) => ({ ...p })),
          }
        : null;
    }),
    createRankTracker: async (org: string, data: any, lookupId: string) => {
      end(org);
      const tracker = {
        id: `tracker-${trackers.length + 1}`,
        organizationId: org,
        pausedReason: null,
        deletedAt: null,
        emailEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      trackers.push(tracker);
      link(org, lookupId, tracker.id);
      return { id: tracker.id };
    },
    retrackRankTracker: async (
      org: string,
      id: string,
      data: any,
      lookupId: string
    ) => {
      const tracker = owned(org, id);
      if (!tracker) {
        return changed([]);
      }
      Object.assign(tracker, data, { pausedReason: null });
      link(org, lookupId, id);
      return changed([tracker]);
    },
    updateRankTracker: async (org: string, id: string, data: any) => {
      const tracker = owned(org, id);
      Object.assign(tracker ?? {}, data);
      return changed(tracker ? [tracker] : []);
    },
    stopRankTracker: async (org: string, id: string) => end(org, id),
    createRunLookup: async (org: string, run: any, data: any) => {
      const tracker = owned(org, run.trackerId);
      if (
        !tracker ||
        tracker.pausedReason ||
        +tracker.nextRunAt !== +run.due ||
        tracker.keywords.join() !== run.keywords.join()
      ) {
        return;
      }
      tracker.nextRunAt = run.next;
      return createLookup(org, {
        ...data,
        trackerId: tracker.id,
        reportDue: true,
      });
    },
    getDueRankTrackers: jest.fn(async (take: number, orgs?: string[]) =>
      sortBy(
        trackers.filter(
          (t) =>
            swept(t, orgs) &&
            live(t) &&
            !t.pausedReason &&
            +t.nextRunAt <= Date.now()
        ),
        (t) => +t.nextRunAt
      )
        .slice(0, take)
        .map((t) => ({ ...t }))
    ),
    getPausedRankTrackers: async (take: number, orgs?: string[]) =>
      sortBy(
        trackers.filter(
          (t) =>
            swept(t, orgs) &&
            live(t) &&
            t.pausedReason &&
            +t.updatedAt <= Date.now() - 60 * 60 * 1000
        ),
        (t) => +t.updatedAt
      )
        .slice(0, take)
        .map((t) => ({ ...t })),
    pauseRankTracker: async (org: string, id: string, due: Date) => {
      const tracker = owned(org, id);
      if (!tracker || tracker.pausedReason || +tracker.nextRunAt !== +due) {
        return changed([]);
      }
      Object.assign(tracker, {
        pausedReason: 'credits',
        updatedAt: new Date(),
      });
      return changed([tracker]);
    },
    postponeRankTracker: async (
      org: string,
      id: string,
      due: Date,
      next: Date
    ) => {
      const tracker = owned(org, id);
      if (!tracker || tracker.pausedReason || +tracker.nextRunAt !== +due) {
        return changed([]);
      }
      tracker.nextRunAt = next;
      return changed([tracker]);
    },
    setRankTrackerPause: async (
      org: string,
      id: string,
      pausedReason: string | null
    ) => {
      const tracker = owned(org, id);
      if (tracker?.pausedReason) {
        Object.assign(tracker, { pausedReason, updatedAt: new Date() });
      }
      return changed(tracker ? [tracker] : []);
    },
    getRunningRankRuns: async (take: number, orgs?: string[]) =>
      lookups
        .filter(
          (p) =>
            swept(p, orgs) &&
            p.status === 'running' &&
            p.trackerId &&
            !deleted.has(p.organizationId)
        )
        .slice(0, take)
        .map(({ organizationId }) => ({ organizationId })),
    getRankRunsToReport: async (take: number, orgs?: string[]) =>
      sortBy(
        lookups.filter(
          (p) =>
            swept(p, orgs) &&
            p.reportDue &&
            ended(p) &&
            !deleted.has(p.organizationId) &&
            active(p.trackerId)
        ),
        (p) => p.createdAt
      )
        .filter(
          (p, i, rows) =>
            rows.findIndex((o) => o.trackerId === p.trackerId) === i
        )
        .filter(
          (p) =>
            !waitsForAiEmail(
              {
                createdAt: p.createdAt,
                emailEnabled: active(p.trackerId).emailEnabled,
              },
              aiTrackers(p.organizationId)
            )
        )
        .slice(0, take)
        .map(({ organizationId, trackerId }) => ({
          organizationId,
          trackerId,
        })),
    claimWebsiteReport: async () => ({ count: 0 }),
    claimRankReport: async (org: string, trackerId: string) => {
      const rows = lookups.filter(
        (p) =>
          p.organizationId === org &&
          p.trackerId === trackerId &&
          p.reportDue &&
          ended(p)
      );
      rows.forEach((p) => (p.reportDue = false));
      return changed(rows);
    },
  };

  return { lookups, trackers, repository };
};
