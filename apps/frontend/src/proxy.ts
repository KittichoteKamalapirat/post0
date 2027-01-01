import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { internalFetch } from '@post0/helpers/utils/internal.fetch';
import { seoOrgs } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import acceptLanguage from 'accept-language';
import {
  cookieName,
  headerName,
  languages,
} from '@post0/react/translation/i18n.config';
import { getCookieUrlFromDomain } from '@post0/helpers/subdomain/subdomain.management';
import { getLogoutLoginUrl } from '@post0/frontend/lib/oauth-account-switch';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import {
  isLaunchpadHost,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import {
  post0AgentLinkHeader,
  post0MarkdownPath,
} from '@post0/frontend/components/post0-site/post0-agent-urls';
acceptLanguage.languages(languages);

// Only the production site may be indexed. Other deployments of the same
// image (dev.post0.ai, self-hosted copies) serve the same pages, so they ask
// search engines not to index them.
const isIndexableHost = () =>
  !!process.env.FRONTEND_URL &&
  new URL(process.env.FRONTEND_URL).host === new URL(POST0_SITE.url).host;

// Deployments other than production (dev.post0.ai, local) show the logo with
// a red DEV pill, so it is obvious which environment is open. Same image, so
// this is decided per request instead of at build time.
const devLogos: Record<string, string> = {
  '/logo.svg': '/dev/logo.svg',
  '/post0/logo.svg': '/dev/logo.svg',
  '/logo-white.svg': '/dev/logo-white.svg',
  '/favicon.png': '/dev/favicon.png',
  '/favicon.ico': '/dev/favicon.ico',
};

// The launch site has its own icons, at the addresses every page links to
const launchpadIcons: Record<string, string> = {
  '/favicon.png': '/post0/launchpad/favicon.png',
  '/favicon.ico': '/post0/launchpad/favicon.png',
  '/apple-touch-icon.png': '/post0/launchpad/icon.png',
};

// Held to a list of workspaces (POST0_SEO_ORGS), the backend says whether the
// current one has SEO, and anything but a yes in a few seconds is answered as
// when SEO is off. /user/self would tell too, but looks the plan up with it
const hasSeoPage = async (request: NextRequest) => {
  if (process.env.POST0_SEO_ENABLED !== 'true') {
    return false;
  }
  if (!seoOrgs()) {
    return true;
  }
  // an admin viewing an account is answered for that account
  const impersonate = request.cookies.get('impersonate')?.value;
  const answer = await internalFetch('/user/seo', {
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
    ...(impersonate ? { headers: { impersonate } } : {}),
  })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  return answer?.seoEnabled === true;
};

export async function proxy(request: NextRequest) {
  const nextUrl = request.nextUrl;

  // A www. host serves the same pages as the bare domain. Send visitors and
  // crawlers to one address so search engines see a single site.
  const host = request.headers.get('host');
  if (host?.startsWith('www.')) {
    return NextResponse.redirect(
      `https://${host.slice(4)}${nextUrl.pathname}${nextUrl.search}`,
      308
    );
  }
  if (launchpadIcons[nextUrl.pathname] && isLaunchpadHost(host)) {
    return NextResponse.rewrite(
      new URL(launchpadIcons[nextUrl.pathname], nextUrl.href)
    );
  }
  if (nextUrl.pathname === '/apple-touch-icon.png') {
    return NextResponse.next();
  }
  if (devLogos[nextUrl.pathname]) {
    return process.env.FRONTEND_URL && !isIndexableHost()
      ? NextResponse.rewrite(new URL(devLogos[nextUrl.pathname], nextUrl.href))
      : NextResponse.next();
  }
  const authCookie =
    request.cookies.get('auth') || request.headers.get('auth');
  const lng = request.cookies.has(cookieName)
    ? acceptLanguage.get(request.cookies.get(cookieName).value)
    : acceptLanguage.get(
        request.headers.get('Accept-Language') ||
          request.headers.get('accept-language')
      );

  const requestHeaders = new Headers(request.headers);
  if (lng) {
    requestHeaders.set(headerName, lng);
  }

  const topResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (lng) {
    topResponse.headers.set(cookieName, lng);
  }

  if (!isIndexableHost()) {
    topResponse.headers.set('X-Robots-Tag', 'noindex');
  }

  // The launch site has its own address, where its pages are at the root and
  // nothing of the app is. They live in src/app/(app)/launchpad.
  const launchpad = launchpadUrl();
  if (isLaunchpadHost(host)) {
    // files the pages use. A product can be called Post0, and has a badge
    if (
      /^\/(icons|post0|uploads)\//.test(nextUrl.pathname) &&
      !nextUrl.pathname.endsWith('/badge.svg')
    ) {
      return topResponse;
    }
    // how AI apps find the sign-in of its MCP URL, and the check of OpenAI that
    // the address is ours
    if (
      /^\/\.well-known\/(oauth-(authorization-server|protected-resource)\/api\/mcp-launchcoco|openai-apps-challenge)$/.test(
        nextUrl.pathname
      )
    ) {
      return topResponse;
    }
    const page = nextUrl.pathname === '/' ? '' : nextUrl.pathname;
    const response = NextResponse.rewrite(
      new URL(`/launchpad${page}${nextUrl.search}`, nextUrl.href),
      { request: { headers: requestHeaders } }
    );
    if (!isIndexableHost()) {
      response.headers.set('X-Robots-Tag', 'noindex');
    }
    return response;
  }
  // The app only keeps the page that signs somebody in there
  if (
    launchpad &&
    /^\/launchpad(\/|$)/.test(nextUrl.pathname) &&
    nextUrl.pathname !== '/launchpad/signin'
  ) {
    return NextResponse.redirect(
      `${launchpad}${nextUrl.pathname.slice('/launchpad'.length)}${
        nextUrl.search
      }`
    );
  }

  // Agents asking for Markdown get the homepage and blog as Markdown
  // (src/app/.well-known/agent-markdown); everyone else gets HTML.
  const markdownPath = post0MarkdownPath(nextUrl.pathname);
  if (markdownPath) {
    topResponse.headers.append('Vary', 'Accept');
    if (/\btext\/markdown\b/i.test(request.headers.get('accept') || '')) {
      const markdown = NextResponse.rewrite(new URL(markdownPath, nextUrl.href));
      markdown.headers.append('Vary', 'Accept');
      return markdown;
    }
  }
  // Link headers to the agent discovery documents.
  if (nextUrl.pathname === '/') {
    topResponse.headers.set('Link', post0AgentLinkHeader());
  }

  if (nextUrl.pathname.startsWith('/modal/') && !authCookie) {
    return NextResponse.redirect(new URL(`/auth/login-required`, nextUrl.href));
  }

  if (
    nextUrl.pathname.startsWith('/uploads/') ||
    nextUrl.pathname.startsWith('/p/') ||
    nextUrl.pathname.startsWith('/provider/') ||
    nextUrl.pathname.startsWith('/icons/') ||
    nextUrl.pathname.startsWith('/post0/') ||
    nextUrl.pathname.startsWith('/.well-known/oauth-authorization-server/') ||
    nextUrl.pathname.startsWith('/.well-known/oauth-protected-resource/') ||
    nextUrl.pathname === '/.well-known/openai-apps-challenge' ||
    // Agent discovery documents (src/components/post0-site/post0-agents.ts).
    nextUrl.pathname === '/.well-known/api-catalog' ||
    nextUrl.pathname === '/.well-known/ai-catalog.json' ||
    nextUrl.pathname.startsWith('/.well-known/agent-skills/') ||
    nextUrl.pathname === '/.well-known/search' ||
    // the consent screen of MCP / OAuth clients handles signed-out visitors
    // itself (sign in and come back, or connect a self-hosted instance)
    nextUrl.pathname.startsWith('/oauth/authorize') ||
    // Public legal pages — must be reachable without sign-in for Meta / Google
    // app review (they scrape these URLs and look for the operator's legal name).
    nextUrl.pathname === '/terms' ||
    nextUrl.pathname === '/privacy' ||
    // Public page that stays out of the sitemap: it answers 404 unless
    // POST0_AGENT_PAGE_ENABLED is on (src/app/(app)/agent/page.tsx).
    nextUrl.pathname === '/agent' ||
    // The launch site, the same way with POST0_LAUNCHPAD_URL.
    nextUrl.pathname === '/launchpad' ||
    nextUrl.pathname.startsWith('/launchpad/') ||
    // Public marketing pages, also listed in src/app/sitemap.ts.
    nextUrl.pathname === '/pricing' ||
    nextUrl.pathname === '/faq' ||
    nextUrl.pathname === '/mcp' ||
    nextUrl.pathname === '/developers' ||
    nextUrl.pathname.startsWith('/mcp/') ||
    nextUrl.pathname === '/schedule' ||
    nextUrl.pathname.startsWith('/schedule/') ||
    nextUrl.pathname.startsWith('/mcp/') ||
    nextUrl.pathname === '/guides' ||
    nextUrl.pathname.startsWith('/guides/') ||
    nextUrl.pathname === '/compare' ||
    nextUrl.pathname.startsWith('/compare/') ||
    nextUrl.pathname === '/tools' ||
    nextUrl.pathname === '/schedule' ||
    nextUrl.pathname.startsWith('/schedule/') ||
    nextUrl.pathname === '/cross-post' ||
    nextUrl.pathname.startsWith('/cross-post/') ||
    nextUrl.pathname.startsWith('/tools/') ||
    nextUrl.pathname === '/blog' ||
    nextUrl.pathname.startsWith('/blog/') ||
    // Per-post share images (src/app/og/[file]/route.tsx). The proxy matcher
    // only skips top-level files like /og.png, so nested ones are listed here.
    nextUrl.pathname.startsWith('/og/')
  ) {
    return topResponse;
  }

  // Invitation links still need to reach the organization join flow. A
  // signed-out invitee goes to sign up or sign in, which keeps the invite.
  if (nextUrl.pathname === '/' && nextUrl.searchParams.get('org') && !authCookie) {
    return NextResponse.redirect(
      new URL(
        `/auth?org=${encodeURIComponent(nextUrl.searchParams.get('org')!)}`,
        nextUrl.href
      )
    );
  }
  if (nextUrl.pathname === '/' && !nextUrl.searchParams.get('org')) {
    return topResponse;
  }

  if (
    nextUrl.pathname.startsWith('/integrations/social/') &&
    nextUrl.href.indexOf('state=login') === -1
  ) {
    return topResponse;
  }

  // If the URL is logout, delete the cookie and redirect to login
  const logoutLoginUrl = getLogoutLoginUrl(nextUrl);
  if (logoutLoginUrl) {
    const response = NextResponse.redirect(logoutLoginUrl);
    for (const cookie of ['auth', 'showorg', 'impersonate']) {
      response.cookies.set(cookie, '', {
        path: '/',
        ...(!process.env.NOT_SECURED
          ? {
              secure: true,
              httpOnly: true,
              sameSite: false,
            }
          : {}),
        maxAge: -1,
      });
    }
    // Older builds scoped session cookies to the parent domain (".post0.ai");
    // expire that copy too. Appended raw after the loop: cookies.set keys by
    // name and rewrites every Set-Cookie header on each call.
    const legacyDomain = getCookieUrlFromDomain(process.env.FRONTEND_URL!);
    for (const cookie of ['auth', 'showorg', 'impersonate']) {
      response.headers.append(
        'Set-Cookie',
        `${cookie}=; Path=/; Domain=${legacyDomain}; Max-Age=0${
          process.env.NOT_SECURED ? '' : '; Secure; HttpOnly'
        }`
      );
    }
    return response;
  }

  if (
    nextUrl.pathname.startsWith('/auth/register') &&
    process.env.DISABLE_REGISTRATION === 'true'
  ) {
    return NextResponse.redirect(new URL('/auth/login', nextUrl.href));
  }

  const org = nextUrl.searchParams.get('org');
  const url = new URL(nextUrl).search;
  if (!nextUrl.pathname.startsWith('/auth') && !authCookie) {
    const providers = ['google', 'settings'];
    // the text of a post, see OpenNewPost, can hold these words too
    const asked = new URL(nextUrl.href);
    asked.searchParams.delete('text');
    const findIndex = providers.find((p) => asked.href.indexOf(p) > -1);
    const additional = !findIndex
      ? ''
      : (url.indexOf('?') > -1 ? '&' : '?') +
        `provider=${(findIndex === 'settings'
          ? process.env.POST0_GENERIC_OAUTH
            ? 'generic'
            : 'github'
          : findIndex
        ).toUpperCase()}`;
    return NextResponse.redirect(
      new URL(`/auth${url}${additional}`, nextUrl.href)
    );
  }

  // The page's notFound() cannot set the status: the signed in shell renders
  // pages in the browser only.
  if (nextUrl.pathname === '/seo' && !(await hasSeoPage(request))) {
    return NextResponse.rewrite(new URL('/404', nextUrl.href), { status: 404 });
  }

  const dashboard = process.env.IS_GENERAL ? '/launches' : '/analytics';
  // Login reloads the auth page after setting its cookie.
  if (nextUrl.pathname.startsWith('/auth') && authCookie) {
    // Guest sessions need their cookie intact so sign-in can claim their channels.
    if (request.cookies.has('auth')) {
      const self = await internalFetch('/user/self', { cache: 'no-store' })
        .then((response) => response.ok ? response.json() : null)
        .catch(() => null);
      if (self?.post0Guest === true) return topResponse;
    }
    return NextResponse.redirect(new URL(dashboard + url, nextUrl.href));
  }
  if (nextUrl.pathname.startsWith('/auth') && !authCookie) {
    if (org) {
      // the invite waits in a cookie while they sign up or sign in
      const redirect = NextResponse.redirect(
        new URL(nextUrl.pathname, nextUrl.href)
      );
      redirect.cookies.set('org', org, {
        ...(!process.env.NOT_SECURED
          ? {
              path: '/',
              secure: true,
              httpOnly: true,
              sameSite: false,
            }
          : {}),
        expires: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      });
      return redirect;
    }
    return topResponse;
  }
  try {
    if (org) {
      const { id } = await (
        await internalFetch('/user/join-org', {
          body: JSON.stringify({
            org,
          }),
          method: 'POST',
        })
      ).json();
      // an expired or invalid invite joins nothing, so it isn't reported
      // as an addition
      const redirect = NextResponse.redirect(
        new URL(dashboard + (id ? '?added=true' : ''), nextUrl.href)
      );
      if (id) {
        redirect.cookies.set('showorg', id, {
          ...(!process.env.NOT_SECURED
            ? {
                path: '/',
                secure: true,
                httpOnly: true,
                sameSite: false,
              }
            : {}),
          expires: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365),
        });
      }
      return redirect;
    }
    return topResponse;
  } catch (err) {
    console.log('err', err);
    return NextResponse.redirect(new URL('/auth/logout', nextUrl.href));
  }
}

// See "Matching Paths" below to learn more
export const config = {
  matcher: [
    '/((?!api/|_next/|_static/|_vercel|[\\w-]+\\.\\w+).*)',
    '/logo.svg',
    '/post0/logo.svg',
    '/logo-white.svg',
    '/favicon.png',
    '/favicon.ico',
    '/apple-touch-icon.png',
  ],
};
