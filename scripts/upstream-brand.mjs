#!/usr/bin/env node
// Keeps the upstream project's name out of the repository.
//
//   node scripts/upstream-brand.mjs          list every mention, exit 1 if any
//   node scripts/upstream-brand.mjs --write  rename paths and rewrite contents
//
// --write is idempotent. Run it on a branch that predates the rebrand before
// merging main into it, so both sides carry the same renames.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const UPSTREAM = /postiz|gitroom/i;

// The license text and the AGPL modification notice must keep naming the
// original work, and @postiz/wallets is a third-party npm package. The
// Postiz comparison page (and its photo), the scheduler cost guide and the scheduler quiz name Postiz as a competitor, the deploy skill
// quotes the Railway project and service names, and the site credits Postiz
// where it offers the AGPL source.
const ALLOWED_FILES = new Set([
  'LICENSE',
  'NOTICE',
  'pnpm-lock.yaml',
  'scripts/upstream-brand.mjs',
  '.agents/skills/post0-deploy/SKILL.md',
  'apps/frontend/public/post0/compare/postiz.png',
  'apps/frontend/public/post0/art/compare/postiz.webp',
  'apps/frontend/src/app/(app)/compare/page.tsx',
  'apps/frontend/src/app/(app)/guides/how-much-does-a-social-media-scheduler-cost/page.tsx',
  'apps/frontend/src/app/(app)/tools/social-media-scheduler-quiz/page.tsx',
  'apps/frontend/src/components/post0-site/post0-comparisons.ts',
  'apps/frontend/src/components/post0-site/post0-art.ts',
]);
const ALLOWED_SNIPPETS = [
  '@postiz/wallets',
  'modified version of Postiz',
  'based on Postiz',
  'a modified Postiz',
];

const LITERALS = [
  ['ghcr.io/gitroomhq/postiz-app', 'ghcr.io/kittichotekamalapirat/post0'],
  ['github.com/gitroomhq/postiz-app', 'github.com/KittichoteKamalapirat/post0'],
  ['https://api.postiz.com', 'https://post0.ai/api'],
  ['platform.postiz.com', 'post0.ai'],
  ['uploads.gitroom.com/F6LSCD8wrrQ.jpeg', 'post0.ai/no-picture.jpg'],
  ['postiz.example.com', 'post0.example.com'],
  ['postiz.com', 'post0.ai'],
  ['@gitroom/', '@post0/'],
  ['Postiz Cloud', 'Post0'],
  ['postiz_gitroom', 'post0'],
];
const WORDS = [
  [/POSTIZ/g, 'POST0'],
  [/Postiz/g, 'Post0'],
  [/postiz/g, 'post0'],
  [/GITROOM/g, 'POST0'],
  [/Gitroom/g, 'Post0'],
  [/gitroom/g, 'post0'],
];

const rewrite = (text) => {
  const kept = [];
  let out = text;
  ALLOWED_SNIPPETS.forEach((snippet, i) => {
    out = out.split(snippet).join(`\u0000${i}\u0000`);
    kept[i] = snippet;
  });
  for (const [from, to] of LITERALS) out = out.split(from).join(to);
  for (const [from, to] of WORDS) out = out.replace(from, to);
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
};

const mentions = (text) =>
  ALLOWED_SNIPPETS.reduce((t, s) => t.split(s).join(''), text);

const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const tracked = () => git('ls-files', '-z').split('\0').filter(Boolean);
const isText = (buf) => !buf.subarray(0, 8000).includes(0);

const write = process.argv.includes('--write');
const found = [];

for (const path of tracked()) {
  if (ALLOWED_FILES.has(path) || !existsSync(path)) continue;
  let target = path;
  if (UPSTREAM.test(path)) {
    target = rewrite(path);
    if (write) {
      execFileSync('mkdir', ['-p', target.split('/').slice(0, -1).join('/') || '.']);
      git('mv', path, target);
    } else {
      found.push(`${path} (path)`);
      target = path;
    }
  }
  const buf = readFileSync(target);
  if (!isText(buf)) continue;
  const text = buf.toString('utf8');
  if (!UPSTREAM.test(mentions(text))) continue;
  if (write) {
    writeFileSync(target, rewrite(text));
  } else {
    text.split('\n').forEach((line, i) => {
      if (UPSTREAM.test(mentions(line))) found.push(`${path}:${i + 1}: ${line.trim().slice(0, 160)}`);
    });
  }
}

if (!write && found.length) {
  console.error(found.join('\n'));
  console.error(`\n${found.length} mention(s) of the upstream project. Run node scripts/upstream-brand.mjs --write`);
  process.exit(1);
}
