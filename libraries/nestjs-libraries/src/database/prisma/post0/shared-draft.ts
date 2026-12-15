import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';
import { parseFragment } from 'parse5';
import { z } from 'zod';
import { POST0_MAX_DESTINATIONS_PER_BATCH, POST0_PLATFORM_IDENTIFIERS } from '../../../integrations/post0-platform.policy';

const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/);
const yesNo = z.enum(['yes', 'no']);
const settings = {
  'instagram-standalone': z.object({ post_type: z.literal('post') }),
  facebook: z.object({ post_type: z.literal('post') }),
  threads: z.object({}),
  linkedin: z.object({ post_as_images_carousel: z.literal(false) }),
  x: z.object({ who_can_reply_post: z.literal('everyone') }),
  pinterest: z.object({
    board: z.string().regex(/^\d+$/).optional(),
    title: z.string().max(100).optional(),
    link: z.string().url().or(z.literal('')).optional(),
  }),
  youtube: z.object({
    title: z.string().max(100),
    type: z.enum(['public', 'private', 'unlisted']),
    selfDeclaredMadeForKids: yesNo,
  }),
  tiktok: z.object({
    content_posting_method: z.enum(['DIRECT_POST', 'UPLOAD']),
    privacy_level: z.enum([
      'PUBLIC_TO_EVERYONE',
      'MUTUAL_FOLLOW_FRIENDS',
      'FOLLOWER_OF_CREATOR',
      'SELF_ONLY',
    ]),
    comment: z.boolean(),
    duet: z.boolean(),
    stitch: z.boolean(),
    disclose: z.boolean(),
    brand_content_toggle: z.boolean(),
    brand_organic_toggle: z.boolean(),
    video_made_with_ai: z.boolean(),
    autoAddMusic: yesNo,
  }),
};
type Platform = keyof typeof settings;
const destination = z.object({
  integrationId: identifier,
  provider: z.enum(POST0_PLATFORM_IDENTIFIERS),
  settings: z.record(z.unknown()),
});
const media = z.object({
  id: identifier,
  path: z.string().min(1).max(4096),
  thumbnail: z.string().nullish(),
});

export const draftRef = z.object({
  id: identifier,
  version: z.string().regex(/^[a-f0-9]{64}$/),
});
export type DraftRef = z.infer<typeof draftRef>;
const draft = draftRef.partial({ version: true }).extend({
  text: z.string().max(100000),
  media: z.array(media.strict()).max(10),
  destinations: z
    .array(destination)
    .min(1)
    .max(POST0_MAX_DESTINATIONS_PER_BATCH),
});
export type DraftInput = z.infer<typeof draft>;

function normalizeSettings(provider: string, raw: unknown, stored = false) {
  if (
    !Object.prototype.hasOwnProperty.call(settings, provider) ||
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw)
  )
    return;
  const schema = settings[provider as Platform];
  const entries = Object.entries(raw).filter(([key, value]) => {
    if (key === '__type') return false;
    // The web editor stores the closing-reply template even with its switch off.
    if (
      stored &&
      provider === 'threads' &&
      key === 'thread_finisher' &&
      typeof value === 'string' &&
      'active_thread_finisher' in raw &&
      raw.active_thread_finisher === false
    )
      return false;
    if (Object.prototype.hasOwnProperty.call(schema.shape, key)) return true;
    if (
      [
        'creator_info_loaded',
        'creator_can_post',
        'max_video_post_duration_sec',
      ].includes(key)
    )
      return false;
    return (
      value != null &&
      value !== false &&
      value !== '' &&
      !(Array.isArray(value) && !value.length)
    );
  });
  const parsed = schema
    .partial()
    .strict()
    .safeParse(Object.fromEntries(entries));
  if (parsed.success) return parsed.data;
}

function supportedMedia(items: DraftInput['media']) {
  if (
    items.length > 10 ||
    new Set(items.map((item) => item.id)).size !== items.length
  )
    return false;
  return (
    (items.length === 1 && /\.mp4(?:[?#]|$)/i.test(items[0].path)) ||
    items.every((item) => /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(item.path))
  );
}

export function parseDraft(body: unknown): DraftInput {
  const parsed = draft.safeParse(body);
  if (!parsed.success) throw new BadRequestException('Invalid draft.');
  const input = parsed.data;
  if (!input.version && !z.string().uuid().safeParse(input.id).success) {
    throw new BadRequestException('A draft UUID is required.');
  }
  if (!input.text.trim() && !input.media.length)
    throw new BadRequestException('Add text or media.');
  if (!supportedMedia(input.media))
    throw new BadRequestException('Unsupported draft media.');
  if (
    new Set(input.destinations.map((d) => d.integrationId)).size !==
    input.destinations.length
  ) {
    throw new BadRequestException('Choose each account only once.');
  }
  for (const item of input.destinations) {
    const safe = normalizeSettings(item.provider, item.settings);
    if (!safe) throw new BadRequestException('Unsupported draft settings.');
    item.settings = safe;
  }
  return input;
}

export const draftSelect = {
  id: true,
  batchId: true,
  group: true,
  updatedAt: true,
  content: true,
  settings: true,
  image: true,
  integrationId: true,
  post0BatchId: true,
  intervalInDays: true,
  integration: { select: { providerIdentifier: true } },
  _count: {
    select: { childrenPost: { where: { deletedAt: null as null } }, tags: true },
  },
} satisfies Prisma.PostSelect;
export type DraftRow = Prisma.PostGetPayload<{ select: typeof draftSelect }>;

function decode(json: string | null, fallback: unknown): unknown {
  if (!json) return fallback;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function calendarMedia(image: string | null) {
  const files = decode(image, []);
  const first = Array.isArray(files) ? files[0] : null;
  return {
    mediaCount: Array.isArray(files) ? files.length : 0,
    mediaPath: typeof first?.path === 'string' ? first.path : undefined,
    thumbnailPath:
      typeof first?.thumbnail === 'string' ? first.thumbnail : undefined,
  };
}

// Native captions are plain text. Only paragraph boundaries and line breaks
// can survive a native edit without deleting web formatting or mentions.
export function draftHTML(text: string) {
  if (!text) return '';
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return '<p>' + escaped.replace(/\r\n?|\n/g, '<br>') + '</p>';
}

function draftCaption(content: string) {
  const nodes = parseFragment(content).childNodes;
  let simple = true;
  let text = '';
  for (const [index, node] of nodes.entries()) {
    const paragraph = node.nodeName === 'p' && 'childNodes' in node;
    if (paragraph && index) text += '\n';
    if (paragraph && 'attrs' in node && node.attrs.length) simple = false;
    const contents = paragraph ? node.childNodes : [node];
    for (const child of contents) {
      if (child.nodeName === '#text' && 'value' in child) text += child.value;
      else if (child.nodeName === 'br') text += '\n';
      else simple = false;
    }
  }
  return { text: simple ? text : content, simple };
}

export function sharedDraft(rows: DraftRow[]) {
  const [first] = rows;
  const caption = draftCaption(first.content);
  const rawFiles = decode(first.image, []);
  const files = z.array(media).safeParse(rawFiles);
  const attachments = files.success ? files.data : [];
  let editable =
    caption.simple &&
    files.success &&
    Array.isArray(rawFiles) &&
    // iOS cannot round-trip alt text or custom video cover timestamps yet.
    !rawFiles.some((file) => file.alt || file.thumbnailTimestamp != null ||
      (file.thumbnail && /\.mp4(?:[?#]|$)/i.test(file.path)) ||
      Object.keys(file).some(key => /crop|cover/i.test(key) && file[key] != null)) &&
    supportedMedia(attachments) &&
    rows.length <= POST0_MAX_DESTINATIONS_PER_BATCH;
  const destinations = rows.map((row) => {
    const provider = row.integration.providerIdentifier;
    const values = normalizeSettings(provider, decode(row.settings, {}), true);
    if (
      !values ||
      row.content !== first.content ||
      row.image !== first.image ||
      row._count.childrenPost ||
      row._count.tags ||
      row.intervalInDays ||
      row.post0BatchId
    )
      editable = false;
    return {
      integrationId: row.integrationId,
      provider,
      settings: values ?? {},
    };
  });
  if (new Set(destinations.map((item) => item.integrationId)).size !== rows.length)
    editable = false;
  const version = createHash('sha256')
    .update(JSON.stringify(rows))
    .digest('hex');
  return {
    id: first.batchId ?? first.group,
    version,
    updatedAt: new Date(
      Math.max(...rows.map((row) => row.updatedAt.getTime()))
    ).toISOString(),
    text: caption.text,
    media: attachments,
    destinations,
    editable,
  };
}

export function assertCurrent(rows: DraftRow[], ref: DraftRef) {
  const current = rows.length ? sharedDraft(rows) : undefined;
  if (
    !current?.editable ||
    current.version !== ref.version ||
    current.id !== ref.id
  ) {
    throw new ConflictException(
      'The draft changed. Refresh before continuing.'
    );
  }
}
