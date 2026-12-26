#!/usr/bin/env node
// Post0 CLI: a thin client for the Post0 public API (https://post0.ai/developers).
// No dependencies: Node 20+ has fetch, FormData and fs.openAsBlob.

import { openAsBlob } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

const DEFAULT_API = 'https://post0.ai/api';
const CONFIG_PATH = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
  'post0',
  'config.json'
);

const HELP = `Post0 CLI

Usage: post0 <command> [options]

Commands:
  login <api-key>              Save your API key (Settings > Agents & API)
  whoami                       Show the workspace the key belongs to
  channels                     List connected channels and their ids
  upload <file-or-url>         Upload an image or video, print its id and path
  post <text> --to <ids>       Create a post on one or more channels
      --to <id,id>             Channel ids from "post0 channels" (required)
      --media <file-or-url>    Attach media, repeat for a carousel
      --at <time>              ISO time, for example 2027-03-01T18:00:00+07:00
      --now                    Publish right away
      --draft                  Save as a draft (default when no --at or --now)
      --settings <json>        Platform settings for every channel,
                               for example '{"title":"My video"}' for YouTube
  posts [--from d] [--until d] List posts between two dates (default: next 7 days)
  delete <post-id>             Delete a post and the rest of its group

Options:
  --api <url>                  API base URL (default ${DEFAULT_API}, or POST0_API_URL)
  --json                       Print raw JSON
  -h, --help                   Show this help

The key is read from POST0_API_KEY first, then from ${CONFIG_PATH}.`;

const fail = (message) => {
  console.error(`post0: ${message}`);
  process.exit(1);
};

const readConfig = async () => {
  try {
    return JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
};

const client = async (options) => {
  const config = await readConfig();
  const apiKey = process.env.POST0_API_KEY || config.apiKey;
  if (!apiKey) {
    fail('no API key. Run "post0 login <api-key>" or set POST0_API_KEY.');
  }
  const base = (
    options.api ||
    process.env.POST0_API_URL ||
    config.api ||
    DEFAULT_API
  ).replace(/\/$/, '');

  return async (method, path, body) => {
    const isForm = body instanceof FormData;
    const response = await fetch(`${base}/public/v1${path}`, {
      method,
      headers: {
        Authorization: apiKey,
        ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
    const text = await response.text();
    let data = text;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // keep the raw text
    }
    if (!response.ok) {
      const reason =
        (data && (data.msg || data.message || data.error)) || text || '';
      fail(`${response.status} ${response.statusText}. ${[reason].flat().join(' ')}`);
    }
    return data;
  };
};

const isUrl = (value) => /^https?:\/\//i.test(value);

const MIME_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

const uploadOne = async (api, source) => {
  if (isUrl(source)) {
    return api('POST', '/upload-from-url', { url: source });
  }
  const form = new FormData();
  const extension = source.split('.').pop().toLowerCase();
  const type = MIME_TYPES[extension] || 'application/octet-stream';
  form.append('file', await openAsBlob(source, { type }), basename(source));
  return api('POST', '/upload', form);
};

const print = (options, data, lines) => {
  if (options.json || !lines) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  for (const line of lines) {
    console.log(line);
  }
};

const commands = {
  async login(options, [apiKey]) {
    if (!apiKey) {
      fail('usage: post0 login <api-key>');
    }
    const config = await readConfig();
    await mkdir(dirname(CONFIG_PATH), { recursive: true });
    await writeFile(
      CONFIG_PATH,
      JSON.stringify(
        { ...config, apiKey, ...(options.api ? { api: options.api } : {}) },
        null,
        2
      ),
      { mode: 0o600 }
    );
    console.log(`Saved to ${CONFIG_PATH}`);
  },

  async whoami(options) {
    const api = await client(options);
    const me = await api('GET', '/me');
    print(options, me, [`${me.organization.name} (${me.organization.id})`]);
  },

  async channels(options) {
    const api = await client(options);
    const list = await api('GET', '/integrations');
    print(
      options,
      list,
      list.map(
        (channel) =>
          `${channel.id}  ${channel.identifier.padEnd(18)} ${channel.name}${
            channel.disabled ? '  (disabled)' : ''
          }`
      )
    );
  },

  async upload(options, [source]) {
    if (!source) {
      fail('usage: post0 upload <file-or-url>');
    }
    const api = await client(options);
    const media = await uploadOne(api, source);
    print(options, media, [`${media.id}  ${media.path}`]);
  },

  async post(options, words) {
    const content = words.join(' ');
    const channels = (options.to || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    if (!content && !options.media?.length) {
      fail('add text or --media');
    }
    if (!channels.length) {
      fail('add --to with channel ids from "post0 channels"');
    }
    let settings = {};
    if (options.settings) {
      try {
        settings = JSON.parse(options.settings);
      } catch {
        fail('--settings must be JSON');
      }
    }
    const api = await client(options);
    const image = [];
    for (const source of options.media || []) {
      const media = await uploadOne(api, source);
      image.push({ id: media.id, path: media.path });
    }
    const type = options.now ? 'now' : options.at ? 'schedule' : 'draft';
    const date = options.at ? new Date(options.at) : new Date();
    if (Number.isNaN(date.getTime())) {
      fail(`--at "${options.at}" is not a date`);
    }
    const created = await api('POST', '/posts', {
      type,
      date: date.toISOString(),
      shortLink: false,
      tags: [],
      creationMethod: 'CLI',
      posts: channels.map((id) => ({
        integration: { id },
        value: [{ content, image }],
        settings,
      })),
    });
    print(
      options,
      created,
      [
        `${type === 'draft' ? 'Draft saved' : type === 'now' ? 'Publishing' : `Scheduled for ${date.toLocaleString()}`} on ${channels.length} channel${channels.length === 1 ? '' : 's'}.`,
        ...(Array.isArray(created)
          ? created.map((post) => `${post.postId}  ${post.integration}`)
          : []),
      ]
    );
  },

  async posts(options) {
    const start = options.from ? new Date(options.from) : new Date();
    const end = options.until
      ? new Date(options.until)
      : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    const api = await client(options);
    const query = new URLSearchParams({
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    });
    const { posts } = await api('GET', `/posts?${query}`);
    print(
      options,
      posts,
      posts.map(
        (post) =>
          `${post.id}  ${post.publishDate}  ${post.state.padEnd(9)} ${
            post.integration?.providerIdentifier || ''
          }  ${(post.content || '').replace(/<[^>]+>/g, '').slice(0, 60)}`
      )
    );
  },

  async delete(options, [id]) {
    if (!id) {
      fail('usage: post0 delete <post-id>');
    }
    const api = await client(options);
    await api('DELETE', `/posts/${id}`);
    console.log('Deleted.');
  },
};

const main = async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      to: { type: 'string' },
      from: { type: 'string' },
      until: { type: 'string' },
      media: { type: 'string', multiple: true },
      at: { type: 'string' },
      now: { type: 'boolean' },
      draft: { type: 'boolean' },
      settings: { type: 'string' },
      api: { type: 'string' },
      json: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [name, ...rest] = positionals;
  if (!name || values.help || !commands[name]) {
    console.log(HELP);
    process.exit(name && !commands[name] && !values.help ? 1 : 0);
  }
  await commands[name](values, rest);
};

main().catch((error) => fail(error.message));
