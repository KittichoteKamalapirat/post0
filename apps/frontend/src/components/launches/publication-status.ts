import type { State } from '@prisma/client';

const ONE_HOUR_MS = 60 * 60 * 1000;
const TWO_MINUTES_MS = 2 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;

type PublicationPost = {
  state: State;
  publishDate: Date | string;
};

// Mobile batches only support mutations through the scheduled-post API.
// canEditSchedule comes from the server and includes ownership checks.
export function canModifyCalendarPost(post: {
  creationMethod?: string | null;
  state: State;
  canEditSchedule?: boolean;
  intervalInDays?: number | null;
}): boolean {
  return (
    post.creationMethod !== 'POST0' ||
    (post.state === 'QUEUE' && post.canEditSchedule === true && !post.intervalInDays)
  );
}

// A failed or published iPhone post has nothing left running for it, so its
// channel's post can be deleted even though it can't be edited here.
export function canDeleteCalendarPost(post: {
  creationMethod?: string | null;
  state: State;
  canEditSchedule?: boolean;
  intervalInDays?: number | null;
}): boolean {
  return (
    canModifyCalendarPost(post) ||
    (post.creationMethod === 'POST0' &&
      (post.state === 'ERROR' || post.state === 'PUBLISHED') &&
      !post.intervalInDays)
  );
}

const publicationStatuses = {
  draft: {
    phase: 'draft',
    label: 'Draft',
    translationKey: 'draft',
    tone: 'neutral',
  },
  failed: {
    phase: 'failed',
    label: 'Failed',
    translationKey: 'failed',
    tone: 'danger',
  },
  blocked: {
    phase: 'blocked',
    label: 'Held',
    translationKey: 'post0_held',
    tone: 'warning',
  },
  published: {
    phase: 'published',
    label: 'Published',
    translationKey: 'published',
    tone: 'success',
  },
  scheduled: {
    phase: 'scheduled',
    label: 'Scheduled',
    translationKey: 'scheduled',
    tone: 'info',
  },
  submitted: {
    phase: 'submitted',
    label: 'Submitted',
    translationKey: 'submitted',
    tone: 'warning',
  },
} as const;

export type PublicationStatus =
  (typeof publicationStatuses)[keyof typeof publicationStatuses];

// The one colour of each status, as the dot beside its name. Every view (week
// card, month chip, list row, inspector) takes it from here, so a status never
// changes colour between views.
export const publicationToneDot: Record<PublicationStatus['tone'], string> = {
  neutral: 'bg-post0-muted',
  danger: 'bg-post0-accent',
  success: 'bg-post0-green',
  info: 'bg-post0-ink',
  warning: 'bg-post0-amber',
};

const assertNever = (state: never): never => {
  throw new Error(`Unknown publication state: ${state}`);
};

const publishTime = (post: PublicationPost) =>
  new Date(post.publishDate).getTime();

export const getPublicationStatus = (
  post: PublicationPost,
  now = Date.now()
): PublicationStatus => {
  switch (post.state) {
    case 'DRAFT':
      return publicationStatuses.draft;
    case 'ERROR':
      return publicationStatuses.failed;
    case 'BLOCKED':
      return publicationStatuses.blocked;
    case 'PUBLISHED':
      return publicationStatuses.published;
    case 'QUEUE':
      return publishTime(post) > now
        ? publicationStatuses.scheduled
        : publicationStatuses.submitted;
    default:
      return assertNever(post.state);
  }
};

const getQueuedPostRefreshInterval = (post: PublicationPost, now: number) => {
  const scheduledFor = publishTime(post);

  if (!Number.isFinite(scheduledFor)) {
    return ONE_HOUR_MS;
  }

  if (scheduledFor > now) {
    return Math.min(ONE_HOUR_MS, scheduledFor - now);
  }

  const age = now - scheduledFor;
  if (age < TWO_MINUTES_MS) {
    return 5000;
  }
  if (age <= TEN_MINUTES_MS) {
    return 15000;
  }
  return 60000;
};

export const getPublicationRefreshInterval = (
  data: { posts?: PublicationPost[] } | undefined,
  now = Date.now()
) => {
  const queuedPosts = (data?.posts || []).filter(
    (post) => post.state === 'QUEUE'
  );

  if (queuedPosts.length === 0) {
    return ONE_HOUR_MS;
  }

  return Math.min(
    ...queuedPosts.map((post) => getQueuedPostRefreshInterval(post, now))
  );
};
