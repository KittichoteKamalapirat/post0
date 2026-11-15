import { createServer } from 'node:http';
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
  ['bluesky', 'Bluesky'],
  ['reddit', 'Reddit'],
].map(([identifier, name]) => ({ identifier, name, isExternal: false, isWeb3: false }));

const channels = [
  ['c1', 'tiktok', 'Maya Bakes'],
  ['c2', 'youtube', 'Maya Bakes TV'],
  ['c3', 'instagram-standalone', 'maya.bakes'],
  ['c4', 'linkedin', 'Maya Lindqvist'],
].map(([id, identifier, name]) => ({
  id, internalId: id, name, identifier, disabled: false, editor: 'normal', stripLinks: false,
  picture: `/icons/platforms/${identifier}.png`, inBetweenSteps: false, refreshNeeded: false,
  isCustomFields: false, display: name, type: 'social', time: [{ time: 120 }, { time: 400 }, { time: 700 }],
  changeProfilePicture: false, changeNickName: false, customer: null, additionalSettings: '[]',
}));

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
    [0, 1, 'c1', 'Sourdough in 60 seconds', 'PUBLISHED', recipes],
    [0, 3, 'c3', 'Morning bake, golden crust', 'PUBLISHED'],
    [1, 2, 'c2', 'Full croissant lamination tutorial', 'PUBLISHED'],
    [2, 1, 'c4', 'What running a bakery taught me about shipping', 'QUEUE'],
    [3, 2, 'c1', 'Cinnamon buns, the slow way', 'QUEUE', recipes],
    [3, 4, 'c3', 'Behind the counter', 'QUEUE'],
    [4, 1, 'c2', 'Weekend bread box Q&A', 'QUEUE'],
    [5, 3, 'c1', 'Rye starter check-in', 'QUEUE'],
  ].map(([day, hour, channel, content, state, tag], i) => {
    const c = channels.find((x) => x.id === channel);
    return {
      id: `p${i}`, content: `<p>${content}</p>`, publishDate: at(day, hour), releaseURL: null,
      releaseId: state === 'PUBLISHED' ? `r${i}` : null,
      state, intervalInDays: null, group: `g${i}`, creationMethod: 'WEB', tags: tag ? [{ tag }] : [],
      integration: { id: c.id, providerIdentifier: c.identifier, name: c.name, picture: c.picture },
    };
  });
};

const routes = {
  'GET /integrations/list': { integrations: channels },
  'GET /posts': () => minifyPosts({ posts: weekPosts() }),
  'GET /posts/list': () =>
    minifyPostsList({ posts: weekPosts(), total: 8, page: 0, limit: 100, hasMore: false }),
  'GET /sets': [],
  'GET /third-party': [],
  'GET /posts/tags': { tags: [recipes] },
  'GET /media/video-options': [],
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
    posts: [{ ...post, image: [], delay: 0, settings: '{}' }],
  };
};

createServer((req, res) => {
  const path = req.url.split('?')[0];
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
  res.end(JSON.stringify(typeof body === 'function' ? body(req) : body ?? {}));
}).listen(port, () => console.log(`fixture backend on :${port}`));
