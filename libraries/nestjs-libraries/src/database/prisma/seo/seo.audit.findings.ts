import {
  SEO_AUDIT_KINDS,
  SeoAuditFinding,
  SeoAuditIssue,
  SeoAuditKind,
  SeoAuditReport,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { isHostOn } from '@post0/nestjs-libraries/integrations/social/public-link';
import {
  auditUrl,
  isBusy,
  pageKey,
  SeoAuditContent,
  SeoAuditPageFacts,
} from './seo.audit.page';

// What is wrong with a website, worked out from what was read of it. Each page
// starts at 100, loses 30 a problem and 10 a warning, and stops at 0. The
// score of the website is the average over the pages read. A page we could not
// read is listed, and neither counted nor scored.
const PENALTY = { problem: 30, warning: 10 } as const;

const TITLE_LENGTH = 60;
// the same limits as the one page check, see site-check.service
const ENOUGH_WORDS = 100;
const HARDLY_ANY_WORDS = 30;
// broken links named on a page, the count of the rest is enough
const NAMED_LINKS = 3;

type Row = { url: string; facts: SeoAuditPageFacts };

// the worst thing found on a page names it
export const pageSeverity = (found: SeoAuditFinding[]) => {
  const severities = found.map(({ kind }) => SEO_AUDIT_KINDS[kind].severity);
  return severities.includes('problem')
    ? 'problem'
    : severities.length
    ? 'warning'
    : 'fine';
};

// a login, a refusal and "slow down" say nothing about the link that led there
const isClosed = (status: number | null) => status === 401 || status === 403;
const isError = (status: number | null) =>
  status !== null && status >= 400 && !isClosed(status) && !isBusy(status);
const isBroken = (facts: SeoAuditPageFacts) =>
  facts.failure === 'loop' || isError(facts.status);
const isUnread = (facts: SeoAuditPageFacts) =>
  facts.failure === 'robots' || isBusy(facts.status);

const loadingProblem = ({ status, failure }: SeoAuditPageFacts) =>
  failure === 'timeout'
    ? 'No answer in time'
    : failure === 'unreachable'
    ? 'Could not be reached'
    : isError(status)
    ? `Error ${status}`
    : undefined;

const canonicalFinding = (
  facts: SeoAuditPageFacts
): SeoAuditFinding | undefined => {
  const named = auditUrl(facts.content!.canonical || facts.finalUrl);
  if (!named) {
    return undefined;
  }
  // as the one page check has it: blog.example.com may name example.com, and
  // the other way round
  const url = new URL(facts.finalUrl);
  const name = (address: URL) => address.hostname.replace(/^www\./, '');
  if (!isHostOn(url, [name(named)]) && !isHostOn(named, [name(url)])) {
    return { kind: 'canonical_site', detail: named.href };
  }
  return pageKey(named.href) === pageKey(facts.finalUrl)
    ? undefined
    : { kind: 'canonical_page', detail: named.href };
};

const contentFindings = (content: SeoAuditContent): SeoAuditFinding[] => {
  const found: SeoAuditFinding[] = [];
  const add = (kind: SeoAuditKind, detail?: string) =>
    found.push({ kind, ...(detail ? { detail } : {}) });

  if (content.noindex) add('noindex');
  if (!content.title) add('title_missing');
  else if (content.title.length > TITLE_LENGTH) {
    add('title_long', `${content.title.length} characters`);
  }
  if (!content.description) add('description_missing');
  if (!content.headings) add('heading_missing');
  else if (content.headings > 1) add('heading_many', `${content.headings}`);
  if (content.words < HARDLY_ANY_WORDS) {
    add('text_none', `${content.words} words`);
  } else if (content.words < ENOUGH_WORDS) {
    add('text_little', `${content.words} words`);
  }
  if (content.imagesWithoutAlt) {
    add(
      'images_alt',
      `${content.imagesWithoutAlt} image${
        content.imagesWithoutAlt > 1 ? 's' : ''
      }`
    );
  }
  if (!content.lang) add('language_missing');
  return found;
};

// every page another page we read links to, followed through its redirects. A
// link from a page to itself, as to "#top", does not count
const linkedTo = (rows: Row[], byUrl: Map<string, SeoAuditPageFacts>) => {
  const linked = new Set<string>();
  rows.forEach(({ facts }) => {
    const own = pageKey(facts.finalUrl);
    facts.content?.links.forEach((link) => {
      const key = pageKey(byUrl.get(link)?.finalUrl ?? link);
      if (key !== own) {
        linked.add(key).add(pageKey(link));
      }
    });
  });
  return linked;
};

export function seoAuditReport({
  home,
  rows,
  sitemap,
  linksDone,
  limit,
  blocked,
}: {
  home: string;
  rows: Row[];
  sitemap: { state: SeoAuditReport['sitemap']; urls: string[] };
  // every link found was followed, and every page read whole
  linksDone: boolean;
  limit: SeoAuditReport['limit'];
  blocked: number;
}) {
  const byUrl = new Map(rows.map((row) => [row.url, row.facts]));
  const findings = new Map<string, SeoAuditFinding[]>(
    rows.map((row) => [row.url, []])
  );
  // what an address is called in the lists
  const shown = ({ url, facts }: Row) => (facts.content ? facts.finalUrl : url);
  const add = (url: string, kind: SeoAuditKind, detail?: string) =>
    findings.get(url)!.push({ kind, ...(detail ? { detail } : {}) });

  const listed = new Set(sitemap.urls.map(pageKey));
  const isListed = (row: Row) =>
    listed.has(pageKey(row.facts.finalUrl)) || listed.has(pageKey(row.url));

  const linkedFrom = new Map<string, string>();
  rows.forEach((row) =>
    row.facts.content?.links.forEach((link) => {
      if (!linkedFrom.has(link)) {
        linkedFrom.set(link, shown(row));
      }
    })
  );

  const linked = linksDone ? linkedTo(rows, byUrl) : undefined;
  const titles = new Map<string, string[]>();
  const descriptions = new Map<string, string[]>();
  const share = (seen: Map<string, string[]>, text: string, url: string) => {
    const key = text.toLowerCase();
    if (key) {
      seen.set(key, [...(seen.get(key) ?? []), url]);
    }
  };

  for (const row of rows) {
    const { url, facts } = row;
    // a circle is one fault, however many steps it takes to come round
    if (facts.failure === 'redirects') {
      add(
        url,
        'redirect_chain',
        `More than ${facts.hops} redirects from ${url}, so we stopped`
      );
    } else if (facts.hops > 1 && facts.failure !== 'loop') {
      add(url, 'redirect_chain', `${facts.hops} redirects from ${url}`);
    }
    if (facts.alias) {
      continue;
    }
    if (facts.failure === 'loop') {
      add(url, 'redirect_loop');
      continue;
    }
    if (isUnread(facts)) {
      add(url, isBusy(facts.status) ? 'busy' : 'not_checked');
      continue;
    }
    const problem = loadingProblem(facts);
    if (problem) {
      const from = linkedFrom.get(url);
      add(
        url,
        'not_loading',
        from
          ? `${problem}. Linked from ${from}`
          : listed.has(pageKey(url))
          ? `${problem}. Listed in the sitemap`
          : problem
      );
      continue;
    }
    if (isClosed(facts.status)) add(url, 'closed', `Error ${facts.status}`);
    if (!facts.content) {
      continue;
    }

    const broken = facts.content.links.filter((link) => {
      const target = byUrl.get(link);
      return target && isBroken(target);
    });
    if (broken.length) {
      add(
        url,
        'broken_links',
        broken.slice(0, NAMED_LINKS).join(', ') +
          (broken.length > NAMED_LINKS
            ? ` and ${broken.length - NAMED_LINKS} more`
            : '')
      );
    }
    contentFindings(facts.content).forEach((found) =>
      findings.get(url)!.push(found)
    );
    const canonical = canonicalFinding(facts);
    if (canonical) {
      findings.get(url)!.push(canonical);
    }

    // only pages that can show in search results compete on their words, and
    // only those belong in a sitemap
    const indexable = !facts.content.noindex && !canonical;
    if (indexable) {
      share(titles, facts.content.title, url);
      share(descriptions, facts.content.description, url);
    }
    // visitors start at the home page, so it needs no link
    if (
      linked &&
      url !== home &&
      isListed(row) &&
      !linked.has(pageKey(facts.finalUrl)) &&
      !linked.has(pageKey(url))
    ) {
      add(url, 'sitemap_unlinked');
    }
    // a sitemap lists plain addresses, not the filtered and sorted views of them
    if (
      sitemap.state === 'read' &&
      indexable &&
      !new URL(facts.finalUrl).search &&
      !isListed(row)
    ) {
      add(url, 'sitemap_missing_page');
    }
  }

  for (const [seen, kind] of [
    [titles, 'title_duplicate'],
    [descriptions, 'description_duplicate'],
  ] as const) {
    seen.forEach(
      (urls) => urls.length > 1 && urls.forEach((url) => add(url, kind))
    );
  }

  // an address that only leads to a page already read is not a page of its own
  const pages = rows.filter((row) => !row.facts.alias && !isUnread(row.facts));
  const counts = { total: pages.length, problem: 0, warning: 0, fine: 0 };
  let points = 0;
  for (const row of pages) {
    const severities = findings
      .get(row.url)!
      .map(({ kind }) => SEO_AUDIT_KINDS[kind].severity);
    counts[pageSeverity(findings.get(row.url)!)] += 1;
    points += Math.max(
      0,
      100 - severities.reduce((lost, p) => lost + PENALTY[p], 0)
    );
  }

  const grouped = new Map<SeoAuditKind, SeoAuditIssue['pages']>();
  if (sitemap.state === 'none') {
    grouped.set('sitemap_none', []);
  }
  for (const row of rows) {
    findings
      .get(row.url)!
      .forEach(({ kind, detail }) =>
        grouped.set(kind, [
          ...(grouped.get(kind) ?? []),
          { url: shown(row), ...(detail ? { detail } : {}) },
        ])
      );
  }

  const order = Object.keys(SEO_AUDIT_KINDS);
  const rank = (issue: SeoAuditIssue) =>
    SEO_AUDIT_KINDS[issue.kind].severity === 'problem' ? 0 : 1;
  const issues = [...grouped]
    .map(([kind, list]) => ({ kind, pages: list }))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        b.pages.length - a.pages.length ||
        order.indexOf(a.kind) - order.indexOf(b.kind)
    );

  const report: SeoAuditReport = {
    pages: counts,
    limit,
    blocked,
    sitemap: sitemap.state,
    issues,
  };
  return {
    score: pages.length ? Math.round(points / pages.length) : null,
    report,
    findings,
  };
}
