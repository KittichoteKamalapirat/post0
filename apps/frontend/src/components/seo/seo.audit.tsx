'use client';

import 'reflect-metadata';
import { FC, useState } from 'react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import {
  RowButton,
  SettingsSection,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  BigNumber,
  Fold,
  Folds,
  ResultCard,
  scoreBand,
} from '@post0/frontend/components/design/result';
import {
  SEO_AUDIT_KINDS,
  SEO_AUDIT_VERSIONS,
  SeoAudit,
  SeoAuditIssue,
  SeoAuditReport,
  SeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  useSeoAudit,
  useSeoAudits,
} from '@post0/frontend/components/seo/use.seo';
import {
  LoadFailed,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import {
  invalidFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';

// React escapes what is shown already
const plain = { escapeValue: false };
const note = 'text-[13px] text-post0-muted';

// the addresses come off a stranger's website: only web addresses are links
const PageAddress: FC<{ url: string }> = ({ url }) =>
  /^https?:\/\//i.test(url) ? (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="underline underline-offset-2"
    >
      {url}
    </a>
  ) : (
    <span>{url}</span>
  );

const Issue: FC<{ issue: SeoAuditIssue }> = ({ issue }) => {
  const t = useT();
  const { title, fix } = SEO_AUDIT_KINDS[issue.kind];

  return (
    <Fold
      title={t(`seo_audit_issue_${issue.kind}`, title)}
      // none: it is about the website as a whole
      aside={issue.pages.length || undefined}
    >
      <p className="text-[14px] leading-[1.5]">
        {t(`seo_audit_fix_${issue.kind}`, fix)}
      </p>
      <ul className="mt-[10px] flex flex-col gap-[10px]">
        {issue.pages.map(({ url, detail }, index) => (
          <li
            key={`${index} ${url}`}
            className="text-[14px] leading-[1.45] [overflow-wrap:anywhere]"
          >
            <PageAddress url={url} />
            {!!detail && <p className={note}>{detail}</p>}
          </li>
        ))}
      </ul>
    </Fold>
  );
};

const Issues: FC<{ title: string; issues: SeoAuditIssue[] }> = ({
  title,
  issues,
}) =>
  issues.length ? (
    <ResultCard title={title}>
      <div className="mt-[14px]">
        <Folds>
          {issues.map((issue) => (
            <Issue key={issue.kind} issue={issue} />
          ))}
        </Folds>
      </div>
    </ResultCard>
  ) : null;

const Report: FC<{ score: number; report: SeoAuditReport }> = ({
  score,
  report: { pages, limit, blocked, sitemap, issues },
}) => {
  const t = useT();
  const band = scoreBand(score);
  const of = (severity: 'problem' | 'warning') =>
    issues.filter((p) => SEO_AUDIT_KINDS[p.kind].severity === severity);
  const limitNote: Record<NonNullable<SeoAuditReport['limit']>, string> = {
    pages: t(
      'seo_audit_limit_pages',
      'We stopped at {{count}} pages, so your website may have more.',
      { count: pages.total }
    ),
    time: t(
      'seo_audit_limit_time',
      'We ran out of time after {{count}} pages, so your website may have more.',
      { count: pages.total }
    ),
    busy: t(
      'seo_audit_limit_busy',
      'The website asked us to slow down, so we stopped after {{count}} pages.',
      { count: pages.total }
    ),
    variants: t(
      'seo_audit_limit_variants',
      'We skipped some addresses that differ only after a question mark. We read {{versions}} of each, plus those in your sitemap.',
      { versions: SEO_AUDIT_VERSIONS }
    ),
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="flex flex-col items-center gap-[10px] py-[8px] text-center">
        <BigNumber
          value={score}
          label={t(`seo_audit_band_${band.name.toLowerCase()}`, band.name)}
          className={band.className}
          size="text-[72px]"
        />
        <p className="text-[16px] font-[600]">
          {t('seo_audit_pages_read', '{{count}} pages read', {
            count: pages.total,
          })}
        </p>
        <p className="text-[14px]">
          {t(
            'seo_audit_counts',
            '{{problem}} with problems, {{warning}} with warnings, {{fine}} fine',
            {
              problem: pages.problem,
              warning: pages.warning,
              fine: pages.fine,
            }
          )}
        </p>
        {limit && <p className={note}>{limitNote[limit]}</p>}
        {!!blocked && (
          <p className={note}>
            {t(
              'seo_audit_blocked',
              'robots.txt asked us to leave out {{count}} addresses.',
              { count: blocked }
            )}
          </p>
        )}
        {(sitemap === 'partial' || sitemap === 'unreadable') && (
          <p className={note}>
            {sitemap === 'partial'
              ? t(
                  'seo_audit_sitemap_part',
                  'We could only read part of your sitemap.'
                )
              : t(
                  'seo_audit_sitemap_unreadable',
                  'We could not read your sitemap.'
                )}
          </p>
        )}
        {!issues.length && (
          <p className="text-[14px] font-[600]">
            {t(
              'seo_audit_clean',
              'We found nothing to fix on the pages we read.'
            )}
          </p>
        )}
      </div>
      <Issues
        title={t('seo_audit_problems', 'Problems')}
        issues={of('problem')}
      />
      <Issues
        title={t('seo_audit_warnings', 'Warnings')}
        issues={of('warning')}
      />
      <p className={note}>
        {t(
          'seo_audit_how_score',
          'Each page starts at 100 and loses 30 for a problem and 10 for a warning. The score is the average.'
        )}
      </p>
    </div>
  );
};

const statusClassName =
  'rounded-[12px] border border-post0-line bg-white px-[18px] py-[14px]';

// How far a check is comes from the list, the one thing the page keeps asking for
const Running: FC<{ audit: SeoAudit; onStopped: () => unknown }> = ({
  audit,
  onStopped,
}) => {
  const t = useT();
  const fetch = useFetch();
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { id, domain, pagesRead, maxPages } = audit;

  const stop = async () => {
    const failed = t(
      'seo_audit_stop_failed',
      'We could not stop the check. Please try again.'
    );
    setStopping(true);
    setProblem(null);
    try {
      const response = await fetch(`/seo/audits/${id}/cancel`, {
        method: 'POST',
      });
      // gone already, there is nothing left to stop
      if (!response.ok && response.status !== 404) {
        setProblem((await serverMessage(response)) || failed);
      }
      await onStopped();
    } catch {
      setProblem(failed);
    } finally {
      setStopping(false);
    }
  };

  return (
    <div className={`flex flex-col gap-[10px] ${statusClassName}`}>
      <p role="status" className="text-[14px] font-[600]">
        {t(
          'seo_audit_running',
          'Checking {{site}}. {{count}} of up to {{max}} pages read.',
          {
            site: domain,
            count: pagesRead,
            max: maxPages,
            interpolation: plain,
          }
        )}
      </p>
      <div
        role="progressbar"
        aria-label={t('seo_audit_progress', 'Pages read')}
        aria-valuemin={0}
        aria-valuemax={maxPages}
        aria-valuenow={pagesRead}
        className="h-[6px] overflow-hidden rounded-full bg-post0-fill"
      >
        <div
          className="h-full rounded-full bg-post0-ink transition-[width] motion-reduce:transition-none"
          style={{ width: `${Math.min(100, (pagesRead / maxPages) * 100)}%` }}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-[10px]">
        <p className={note}>
          {t(
            'seo_audit_leave',
            'You can leave this page. The check carries on.'
          )}
        </p>
        <RowButton disabled={stopping} onClick={stop}>
          {t('seo_audit_stop', 'Stop')}
        </RowButton>
      </div>
      <Problem text={problem} />
    </div>
  );
};

const Finished: FC<{ id: string }> = ({ id }) => {
  const t = useT();
  const { data: audit, error, mutate } = useSeoAudit(id);

  if (!audit || audit.status === 'running') {
    return error ? (
      <LoadFailed
        text={t('seo_audit_detail_failed', 'We could not open this check.')}
        onRetry={() => mutate()}
      />
    ) : (
      <Skeleton className="h-[120px] rounded-[12px]" />
    );
  }

  if (audit.status === 'done' && audit.report && audit.score !== null) {
    return <Report score={audit.score} report={audit.report} />;
  }

  return (
    <p className={`text-[14px] ${statusClassName}`}>
      {audit.status === 'cancelled'
        ? t('seo_audit_stopped', 'You stopped this check.')
        : audit.error}
    </p>
  );
};

const Past: FC<{ audits: SeoAudit[]; onOpen: (id: string) => void }> = ({
  audits,
  onOpen,
}) => {
  const t = useT();
  const result = ({ status, score }: SeoAudit) =>
    status === 'running'
      ? t('seo_running', 'Running')
      : status === 'cancelled'
      ? t('seo_audit_status_cancelled', 'Stopped')
      : score === null
      ? t('seo_audit_status_failed', 'Did not finish')
      : t('seo_audit_status_score', 'Score {{score}}', { score });

  return (
    <SettingsSection title={t('seo_audit_past', 'Past checks')}>
      {audits.map((audit) => (
        <div
          key={audit.id}
          className="flex items-center gap-[12px] px-[18px] py-[12px]"
        >
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-[500] [overflow-wrap:anywhere]">
              {audit.domain}
            </p>
            <p className={note}>
              {seoDate(audit.createdAt)} · {result(audit)}
            </p>
          </div>
          <RowButton
            aria-label={t(
              'seo_audit_open_label',
              'Open the check of {{site}} from {{date}}',
              {
                site: audit.domain,
                date: seoDate(audit.createdAt),
                interpolation: plain,
              }
            )}
            onClick={() => onOpen(audit.id)}
          >
            {t('seo_audit_open', 'Open')}
          </RowButton>
        </div>
      ))}
    </SettingsSection>
  );
};

// reads the whole website typed above, not only its home page
export const SeoSiteAudit: FC<{ address: string }> = ({ address }) => {
  const t = useT();
  const fetch = useFetch();
  const { data, error, mutate } = useSeoAudits();
  // the check on screen, the newest until another is picked
  const [chosen, setChosen] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!data) {
    return error ? (
      <LoadFailed
        text={t(
          'seo_audit_load_failed',
          'We could not load your website checks.'
        )}
        onRetry={() => mutate()}
      />
    ) : (
      <Skeleton className="h-[120px] rounded-[12px]" />
    );
  }

  const shown = chosen ?? data.audits[0]?.id;
  const current = data.audits.find((p) => p.id === shown);
  const running = data.audits.some((p) => p.status === 'running');
  const others = data.audits.filter((p) => p.id !== shown);

  const start = async () => {
    setProblem(null);
    if (invalidFields(SeoWebsiteDto, { domain: address }).size) {
      setProblem(
        t('seo_audit_address', 'Write a website above, like example.com.')
      );
      return;
    }
    const failed = t(
      'seo_audit_start_failed',
      'We could not start the check. Please try again.'
    );
    setStarting(true);
    try {
      const response = await fetch('/seo/audits', {
        method: 'POST',
        body: JSON.stringify({ domain: address }),
      });
      if (!response.ok) {
        // the server says which limit or website it was, for the customer
        setProblem((await serverMessage(response)) || failed);
        await mutate();
        return;
      }
      const { id } = await response.json();
      // in the list first, so that its progress is what comes up
      await mutate();
      setChosen(id);
    } catch {
      setProblem(failed);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsSection title={t('seo_audit_title', 'Check every page')}>
        <div className="flex items-center gap-[12px] px-[18px] py-[14px] mobile:flex-col mobile:items-stretch">
          <div className="min-w-0 flex-1 flex flex-col gap-[4px]">
            <p className={note}>
              {t(
                'seo_audit_about',
                'We follow your links and sitemap and read up to {{max}} pages without running JavaScript. Free, {{count}} a day.',
                { max: data.maxPages, count: data.perDay }
              )}
            </p>
            <Problem text={problem} />
          </div>
          <Button
            type="button"
            loading={starting}
            disabled={running}
            onClick={start}
            className="shrink-0"
          >
            {t('seo_audit_start', 'Start full check')}
          </Button>
        </div>
      </SettingsSection>
      {!!shown &&
        (current?.status === 'running' ? (
          <Running key={shown} audit={current} onStopped={mutate} />
        ) : (
          <Finished key={shown} id={shown} />
        ))}
      {!!others.length && <Past audits={others} onOpen={setChosen} />}
    </div>
  );
};
