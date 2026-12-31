import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Page from '../../app/(app)/mcp/page';
import {
  POST0_MCP_SEO_TOOLS,
  POST0_MCP_TOOLS,
} from './post0-assistants';

// the footer is async, so the page is rendered without its frame
vi.mock('./post0-site.chrome', async (original) => ({
  ...(await original<typeof import('./post0-site.chrome')>()),
  Post0SiteHeader: (): null => null,
  Post0SiteFooter: (): null => null,
}));

afterEach(() => vi.unstubAllEnvs());

const BEFORE =
  'The photo, upload, insights and Inspiration tools are on the public URL above. The ChatGPT app keeps its reviewed tool set for now.';
const OPEN = { POST0_SEO_ENABLED: 'true', POST0_SEO_MCP_ENABLED: 'true' };

const render = (env: Record<string, string>) => {
  for (const name of [
    'POST0_SEO_ENABLED',
    'POST0_SEO_MCP_ENABLED',
    'POST0_SEO_ORGS',
  ]) {
    // undefined takes the variable away, which for the list means everyone
    vi.stubEnv(name, env[name]);
  }
  return renderToStaticMarkup(<Page />);
};

describe('the SEO tools on /mcp', () => {
  it.each<[string, Record<string, string>]>([
    ['nothing is set', {}],
    ['only the SEO page is on', { POST0_SEO_ENABLED: 'true' }],
    ['only the MCP switch is on', { POST0_SEO_MCP_ENABLED: 'true' }],
    ['a switch is not "true"', { ...OPEN, POST0_SEO_MCP_ENABLED: '1' }],
    ['SEO is held to a list', { ...OPEN, POST0_SEO_ORGS: 'some-workspace' }],
    ['the list is set and names nobody', { ...OPEN, POST0_SEO_ORGS: '' }],
  ])('are not listed or spoken of while %s', (_, env) => {
    const html = render(env);

    for (const { name } of POST0_MCP_SEO_TOOLS) {
      expect(html).not.toContain(name);
    }
    expect(html).not.toContain('SEO');
    expect(html).toContain(BEFORE);
  });

  it('are listed after the others once SEO is open to everyone', () => {
    const html = render(OPEN);

    const at = [...POST0_MCP_TOOLS, ...POST0_MCP_SEO_TOOLS].map(({ name }) =>
      html.indexOf(`>${name}<`)
    );
    expect(at.every((index) => index >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    for (const { description } of POST0_MCP_SEO_TOOLS) {
      expect(html).toContain(description);
    }
  });

  it('says they are on the public URL and not in the ChatGPT app', () => {
    const html = render(OPEN);

    expect(html).toContain(
      'The photo, upload, insights, Inspiration and SEO tools are on the public URL above. The ChatGPT app keeps its reviewed tool set for now, which has no SEO tools.'
    );
    expect(html).not.toContain(BEFORE);
  });
});
