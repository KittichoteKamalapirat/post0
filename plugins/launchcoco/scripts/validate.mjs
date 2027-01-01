import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = JSON.parse(await readFile(resolve(root, 'plugin.json'), 'utf8'));
const mcp = JSON.parse(await readFile(resolve(root, 'mcp.json'), 'utf8'));
const openai = plugin.extensions?.['com.openai'];
const requiredUrls = [
  'websiteURL',
  'supportURL',
  'privacyPolicyURL',
  'termsOfServiceURL',
];

if (plugin.name !== 'launchcoco' || !/^\d+\.\d+\.\d+$/.test(plugin.version))
  throw new Error('plugin.json must identify a semver Launchcoco release.');
if (!mcp.mcpServers?.launchcoco || Object.keys(mcp.mcpServers).length !== 1)
  throw new Error('mcp.json must declare exactly one Launchcoco server.');
if (mcp.mcpServers.launchcoco.url !== 'https://launchcoco.com/api/mcp-launchcoco')
  throw new Error('Unexpected Launchcoco MCP URL.');
for (const field of requiredUrls) new URL(openai.interface[field]);
if (openai.review.test_cases.positive.length !== 5)
  throw new Error('Exactly five positive cases are required.');
if (openai.review.test_cases.negative.length !== 3)
  throw new Error('Exactly three negative cases are required.');
for (const field of ['composerIcon', 'logo'])
  await access(resolve(root, openai.interface[field]));
console.log('Launchcoco plugin package is valid.');
