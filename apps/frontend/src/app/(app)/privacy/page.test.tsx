import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import PrivacyPage from './page';

vi.mock('@post0/frontend/components/post0-site/post0-site.chrome', () => ({
  Post0EmailLink: () => 'us',
  Post0SiteFooter: (): null => null,
  Post0SiteHeader: (): null => null,
}));

const page = () => {
  const root = document.createElement('div');
  root.innerHTML = renderToStaticMarkup(<PrivacyPage />);
  return root;
};
// the text from one numbered heading to the next
const part = (heading: string) => {
  const start = [...page().querySelectorAll('h2')].find((p) =>
    p.textContent!.includes(heading)
  )!;
  let text = '';
  for (
    let node = start.nextElementSibling;
    node && node.tagName !== 'H2';
    node = node.nextElementSibling
  ) {
    text += node.textContent;
  }
  return text;
};

// both name the companies that are sent what is typed in the SEO section
describe('the privacy page', () => {
  it.each(['Information We Collect', 'Sharing and Disclosure'])(
    'names who is sent a website under "%s"',
    (heading) => {
      expect(part(heading)).toContain('DataForSEO');
      expect(part(heading)).toContain('Ahrefs');
    }
  );
});
