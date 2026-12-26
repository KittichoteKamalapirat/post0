import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Post0PricingLink } from './post0.pricing';

const appStore = 'https://apps.apple.com/us/app/post0/id6827444886';

const renderLink = async (href: string) => {
  const container = document.createElement('div');
  await act(async () => {
    createRoot(container).render(
      <Post0PricingLink href={href} pro={true}>
        Get Post0
      </Post0PricingLink>
    );
  });
  return container.querySelector('a')!.getAttribute('href');
};

describe('Post0PricingLink App Store campaign', () => {
  afterEach(() => localStorage.clear());

  it('names the directory from the saved ref', async () => {
    localStorage.setItem('utm', JSON.stringify('fazier'));
    expect(await renderLink(appStore)).toBe(
      'https://apps.apple.com/app/apple-store/id6827444886?pt=125566149&ct=web_fazier&mt=8'
    );
  });

  it('falls back to the first referrer, then to direct', async () => {
    localStorage.setItem('referrer', 'https://alternativeto.net/software/post0/');
    expect(await renderLink(appStore)).toContain('ct=web_alternativeto_net&');
    localStorage.setItem('referrer', 'https://post0.ai/pricing');
    expect(await renderLink(appStore)).toContain('ct=web_direct&');
  });

  it('leaves other links alone', async () => {
    expect(await renderLink('mailto:hello@post0.ai')).toBe(
      'mailto:hello@post0.ai'
    );
  });
});
