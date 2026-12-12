import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  minifyPosts,
  minifyPostsList,
} from '../../../../libraries/helpers/src/utils/posts.list.minify.ts';

const port = Number(process.env.PORT || 3000);
const social = [
  ['tiktok', 'TikTok'],
  ['youtube', 'YouTube'],
  ['instagram-standalone', 'Instagram'],
  ['x', 'X'],
  ['linkedin', 'LinkedIn'],
  ['facebook', 'Facebook'],
  ['threads', 'Threads'],
  ['pinterest', 'Pinterest'],
].map(([identifier, name]) => ({ identifier, name, isExternal: false, isWeb3: false }));

const channels = [
  ['c1', 'tiktok', 'Maya Bakes'],
  ['c2', 'youtube', 'Maya Bakes TV'],
  ['c3', 'instagram-standalone', 'maya.bakes'],
  ['c4', 'linkedin', 'Maya Lindqvist', true],
  ['c5', 'pinterest', 'Maya Bakes'],
].map(([id, identifier, name, refreshNeeded = false]) => ({
  id, internalId: id, name, identifier, disabled: false, editor: 'normal', stripLinks: false,
  picture: `/icons/platforms/${identifier}.png`, inBetweenSteps: false, refreshNeeded,
  isCustomFields: false, display: name, type: 'social', time: [{ time: 120 }, { time: 400 }, { time: 700 }],
  changeProfilePicture: false, changeNickName: false, customer: null, additionalSettings: '[]',
}));

// files for the media library, served from FIXTURE_MEDIA_DIR when it is set
const mediaDir = process.env.FIXTURE_MEDIA_DIR;
const media = ['sourdough-morning.mp4', 'photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg', 'photo-4.jpg']
  .filter((name) => mediaDir && existsSync(join(mediaDir, name)))
  .map((name, i) => ({ id: `m${i}`, name, path: `http://localhost:${port}/fixture-media/${name}` }));

const recipes = { id: 't1', name: 'Recipes', color: '#e9c46a' };

const weekPosts = () => {
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const at = (day, hour) => {
    const d = new Date(monday);
    d.setUTCDate(d.getUTCDate() + day);
    d.setUTCHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  return [
    [0, 1, 'c1', 'Sourdough in 60 seconds', 'PUBLISHED', recipes, 0],
    [0, 3, 'c3', 'Morning bake, golden crust', 'PUBLISHED', null, 1],
    [1, 2, 'c2', 'Full croissant lamination tutorial', 'PUBLISHED', null, 2],
    [2, 1, 'c4', 'What running a bakery taught me about shipping', 'QUEUE'],
    [3, 2, 'c1', 'Cinnamon buns, the slow way', 'QUEUE', recipes, 3],
    [3, 4, 'c3', 'Behind the counter', 'QUEUE', null, 4],
    [4, 1, 'c2', 'Weekend bread box Q&A', 'QUEUE', null, 0],
    [5, 3, 'c1', 'Rye starter check-in', 'QUEUE', null, 0],
  ].map(([day, hour, channel, content, state, tag, file], i) => {
    const c = channels.find((x) => x.id === channel);
    return {
      id: `p${i}`, content: `<p>${content}</p>`, publishDate: at(day, hour), releaseURL: null,
      image: JSON.stringify(media[file] ? [media[file]] : []),
      releaseId: state === 'PUBLISHED' ? `r${i}` : null,
      state, intervalInDays: null, group: `g${i}`, creationMethod: 'WEB', tags: tag ? [{ tag }] : [],
      integration: { id: c.id, providerIdentifier: c.identifier, name: c.name, picture: c.picture },
    };
  });
};

const routes = {
  'GET /integrations/list': { integrations: channels },
  'GET /posts': () => minifyPosts({ posts: weekPosts() }),
  // filters by state and channel like the real list, newest first for published
  'GET /posts/list': (req) => {
    const query = new URL(req.url, 'http://fixture').searchParams;
    const state = query.get('state') || 'all';
    const only = query.get('integrations')?.split(',');
    const now = Date.now();
    let posts = weekPosts().filter(
      (p) =>
        (!only || only.includes(p.integration.id)) &&
        (state === 'all' ||
          (state === 'published' && p.state === 'PUBLISHED') ||
          (state === 'draft' && p.state === 'DRAFT') ||
          (state === 'scheduled' && p.state === 'QUEUE' && new Date(p.publishDate).getTime() > now))
    );
    if (state === 'published') posts = posts.reverse();
    const limit = Number(query.get('limit') || 100);
    return minifyPostsList({ posts: posts.slice(0, limit), total: posts.length, page: 0, limit, hasMore: posts.length > limit });
  },
  'POST /integrations/disable': (body) => {
    const c = channels.find((x) => x.id === body?.id);
    if (c) c.disabled = true;
    return {};
  },
  'POST /integrations/enable': (body) => {
    const c = channels.find((x) => x.id === body?.id);
    if (c) c.disabled = false;
    return {};
  },
  'GET /sets': [],
  'GET /third-party': [],
  'GET /posts/tags': { tags: [recipes] },
  'GET /media/video-options': [],
  'GET /media': { pages: 1, results: media },
  // accepts every post, so the composer's save path can be walked through
  'POST /posts/valid': (body) =>
    (body?.posts || []).map((post) => {
      const c = channels.find((x) => x.id === post.integration.id);
      return { id: c?.id, identifier: c?.identifier, name: c?.name, valid: true, errors: true };
    }),
  'POST /posts': (body) => ({ group: body?.posts?.[0]?.group }),
  'POST /posts/should-shortlink': { ask: false },
  'POST /integrations/function': (body) =>
    ({
      boards: [
        { id: '101', name: 'Breads' },
        { id: '102', name: 'Pastry' },
      ],
      creatorInfo: {
        creator_nickname: 'mayabakes',
        creator_avatar_url: '',
        privacy_level_options: ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'SELF_ONLY'],
        can_post: true,
        max_video_post_duration_sec: 600,
        comment_disabled: false,
        duet_disabled: false,
        stitch_disabled: false,
      },
    })[body?.name] ?? {},
  'GET /settings/shortlink': { ask: false },
  'GET /posts/find-slot': () => ({ date: new Date(Date.now() + 86400000).toISOString() }),
  'GET /signatures/default': {},
  'GET /integrations': { social, article: [] },
  'GET /user/self': {
    id: 'u1', email: 'maya@post0.app', name: 'Maya', orgId: 'o1', totalChannels: 10000,
    tier: 'ULTIMATE', role: 'SUPERADMIN', isLifetime: false, admin: false, impersonate: false,
    isTrailing: false, allowTrial: false, streakSince: null, publicApi: '', activated: true,
  },
  'GET /user/organizations': [{ id: 'o1', name: 'Post0 Studio', role: 'SUPERADMIN', users: [{ role: 'SUPERADMIN' }] }],
  'GET /announcements': [],
  'GET /notifications': [],
};

// One post group, as the composer loads it to edit or duplicate a post.
const postGroup = (group) => {
  const post = weekPosts().find((p) => p.group === group);
  return post && {
    group,
    integration: post.integration.id,
    integrationPicture: post.integration.picture,
    settings: {},
    posts: [{ ...post, image: JSON.parse(post.image), delay: 0, settings: '{}' }],
  };
};

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (mediaDir && path.startsWith('/fixture-media/')) {
    const file = join(mediaDir, path.slice('/fixture-media/'.length).replace(/\.\./g, ''));
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('content-type', file.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg');
    return createReadStream(file).on('error', () => res.end()).pipe(res);
  }
  const groupMatch = req.method === 'GET' && path.match(/^\/posts\/group\/([^/]+)$/);
  const body = groupMatch
    ? postGroup(groupMatch[1])
    : routes[`${req.method} ${path}`] ?? routes[path];
  console.log(req.method, req.url, body === undefined ? 'MISS' : 'hit');
  res.setHeader('access-control-allow-origin', req.headers.origin || '*');
  res.setHeader('access-control-allow-credentials', 'true');
  res.setHeader('access-control-allow-headers', req.headers['access-control-request-headers'] || '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
  if (req.method === 'OPTIONS') return res.end();
  res.setHeader('content-type', 'application/json');
  if (typeof body !== 'function') return res.end(JSON.stringify(body ?? {}));
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      parsed = undefined;
    }
    res.end(JSON.stringify(body(parsed ?? req)));
  });
}).listen(port, () => console.log(`fixture backend on :${port}`));
