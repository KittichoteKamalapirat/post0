'use client';

import { FC, FormEvent, useEffect, useState } from 'react';
import clsx from 'clsx';
import { capturePostHogEvent } from '@post0/frontend/components/layout/posthog.component';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  SectionLabel,
} from '@post0/frontend/components/design/primitives';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { POST0_SITE } from '@post0/frontend/components/post0-site/post0-site.config';
import { useSiteCheck } from '@post0/frontend/components/post0-site/use.site.check';
import type {
  SiteCheckItem,
  SiteCheckResult,
  SiteCheckStatus,
} from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';

const Mark: FC<{ status: SiteCheckStatus }> = ({ status }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    aria-hidden="true"
    className={clsx(
      'h-[20px] w-[20px] shrink-0',
      status === 'pass' && 'text-post0-green',
      status === 'warn' && 'text-post0-amber',
      status === 'fail' && 'text-post0-accent'
    )}
  >
    <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.14" />
    <path
      d={
        status === 'pass'
          ? 'm6.2 10.3 2.5 2.5 5.1-5.4'
          : status === 'warn'
          ? 'M10 5.8v5M10 13.9v.1'
          : 'm7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6'
      }
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const statusName = { pass: 'Passed', warn: 'Partly', fail: 'Missing' };

// The color never stands alone, the word next to the score says the same
const scoreBand = (score: number) =>
  score >= 90
    ? { name: 'Good', className: 'text-post0-score-good' }
    : score >= 70
    ? { name: 'Fair', className: 'text-post0-score-fair' }
    : score >= 50
    ? { name: 'Weak', className: 'text-post0-score-weak' }
    : { name: 'Poor', className: 'text-post0-score-poor' };

// Each check is one piece of the bar, as wide as the points it is worth
const ScoreBar: FC<{ checks: SiteCheckItem[]; className: string }> = ({
  checks,
  className,
}) => (
  <div className={clsx('flex h-[6px] gap-[3px]', className)} aria-hidden="true">
    {checks.map((check) => (
      <span
        key={check.id}
        style={{ flexGrow: check.max }}
        className="basis-0 overflow-hidden rounded-full bg-post0-fill-strong"
      >
        <span
          style={{ width: `${(check.points / check.max) * 100}%` }}
          className="block h-full rounded-full bg-current"
        />
      </span>
    ))}
  </div>
);

const Fix: FC<{ check: SiteCheckItem; open: boolean }> = ({ check, open }) => (
  <details open={open} className="group">
    <summary className="flex cursor-pointer list-none items-start gap-[14px] rounded-[8px] py-[18px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&::-webkit-details-marker]:hidden">
      <Mark status={check.status} />
      <span className="min-w-0 flex-1">
        <span className="sr-only">{statusName[check.status]}: </span>
        <span className="block text-[16px] font-[600] leading-[20px]">
          {check.label}
        </span>
        <span className="mt-[6px] block text-[15px] leading-[1.5] text-post0-muted [overflow-wrap:anywhere]">
          {check.found}
        </span>
      </span>
      <span className="shrink-0 text-[13px] leading-[20px] tabular-nums text-post0-muted">
        +{check.max - check.points}
      </span>
      <svg
        viewBox="0 0 12 12"
        fill="none"
        aria-hidden="true"
        className="mt-[4px] h-[12px] w-[12px] shrink-0 text-post0-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
      >
        <path
          d="m2.5 4.5 3.5 3.5 3.5-3.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </summary>
    <div className="pb-[22px] sm:ps-[34px]">
      <p className="text-[15px] leading-[1.6]">{check.fix}</p>
      {!!check.code && (
        <div className="relative mt-[14px]">
          <pre className="overflow-x-auto rounded-[10px] bg-post0-fill p-[16px] pe-[92px] text-[13px] leading-[1.6]">
            <code>{check.code}</code>
          </pre>
          <Post0CopyButton
            text={check.code}
            className="absolute end-[10px] top-[10px] border-post0-line bg-white hover:bg-post0-hover"
          />
        </div>
      )}
    </div>
  </details>
);

const Seen: FC<{ seen: SiteCheckResult['seen']; host: string }> = ({
  seen,
  host,
}) => (
  <div className="rounded-[16px] border border-post0-line bg-white p-[24px] [overflow-wrap:anywhere] sm:p-[28px]">
    <p className="text-[13px] text-post0-muted">{host}</p>
    <p className="mt-[4px] text-[18px] font-[600] leading-[1.35]">
      {seen.title || 'No title'}
    </p>
    <p className="mt-[8px] text-[14px] leading-[1.55] text-post0-muted">
      {seen.description || 'No description'}
    </p>
    <div className="mt-[20px] border-t border-post0-hair pt-[20px]">
      {seen.text ? (
        <p className="max-h-[320px] overflow-hidden whitespace-pre-line text-[14px] leading-[1.65] [mask-image:linear-gradient(#000_70%,transparent)]">
          {seen.text}
        </p>
      ) : (
        <p className="text-[14px] leading-[1.65] text-post0-muted">
          Nothing. The page is empty until JavaScript runs.
        </p>
      )}
    </div>
    <p className="mt-[16px] text-[13px] tabular-nums text-post0-muted">
      {seen.words.toLocaleString('en-US')} {seen.words === 1 ? 'word' : 'words'}{' '}
      without JavaScript
    </p>
  </div>
);

// The signed-in app shows the same result in its own narrower column, under its
// own tabs, so there it is one column in smaller type
const LAYOUTS = {
  page: {
    verdict:
      'max-w-[640px] text-[30px] font-[700] leading-[1.15] tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-[40px]',
    score:
      'text-[72px] font-[700] leading-[0.8] tracking-[-0.04em] tabular-nums sm:text-[96px]',
    bar: 'mt-[32px]',
    assistants: 'mt-[40px]',
    body: 'mt-[64px] grid gap-[56px] lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-[72px]',
    heading: 'text-[22px] font-[700] tracking-[-0.01em]',
    section: 'mt-[48px]',
    aside:
      'min-w-0 order-first lg:order-none lg:sticky lg:top-[24px] lg:self-start',
  },
  panel: {
    verdict:
      'text-[20px] font-[700] leading-[1.3] tracking-[-0.01em] [overflow-wrap:anywhere]',
    score:
      'text-[48px] font-[700] leading-[0.8] tracking-[-0.03em] tabular-nums',
    bar: 'mt-[20px]',
    assistants: 'mt-[20px]',
    body: 'mt-[32px] flex flex-col gap-[32px]',
    heading: 'text-[16px] font-[700]',
    section: 'mt-[32px]',
    aside: 'min-w-0',
  },
};

export const SiteCheckReport: FC<{
  result: SiteCheckResult;
  layout?: keyof typeof LAYOUTS;
}> = ({ result, layout = 'page' }) => {
  const style = LAYOUTS[layout];
  const open = result.checks
    .filter((check) => check.fix)
    .sort((a, b) => b.max - b.points - (a.max - a.points));
  const passed = result.checks.filter((check) => !check.fix);
  const band = scoreBand(result.score);

  return (
    <div className="motion-safe:animate-fadeIn">
      <div className="flex flex-col-reverse gap-[20px] sm:flex-row sm:items-end sm:justify-between sm:gap-[48px]">
        <div className="min-w-0 max-w-[640px]">
          <h2 className={style.verdict}>{result.verdict}</h2>
          {!!result.prompt && (
            <div className="mt-[20px] flex flex-wrap items-center gap-x-[16px] gap-y-[10px]">
              <Post0CopyButton
                text={result.prompt}
                label="Copy prompt to fix this"
                className={`min-h-[44px] border-post0-ink ${pillPrimaryClassName}`}
              />
              <span className="text-[14px] text-post0-muted">
                Paste it into the AI that works on your site.
              </span>
            </div>
          )}
        </div>
        <p className="flex shrink-0 items-end gap-[10px] leading-none">
          <span className={clsx(style.score, band.className)}>
            {result.score}
          </span>
          <span className="flex flex-col gap-[6px] text-[16px]">
            <span className="font-[600]">{band.name}</span>
            <span className="text-post0-muted">/ 100</span>
          </span>
        </p>
      </div>
      <div className={style.bar}>
        <ScoreBar checks={result.checks} className={band.className} />
      </div>

      <ul
        className={clsx(
          style.assistants,
          'grid overflow-hidden rounded-[16px] border border-post0-line bg-white divide-y divide-post0-hair sm:grid-cols-5 sm:divide-x sm:divide-y-0'
        )}
      >
        {result.assistants.map((assistant) => (
          <li
            key={assistant.id}
            className="flex items-center justify-between gap-[8px] px-[20px] py-[14px] sm:flex-col sm:items-start sm:py-[18px]"
          >
            <span className="text-[15px] font-[600]">{assistant.name}</span>
            <span className="flex items-center gap-[8px] text-[14px] text-post0-muted">
              <Mark status={assistant.allowed ? 'pass' : 'fail'} />
              {assistant.allowed ? 'Allowed' : 'Kept out'}
            </span>
          </li>
        ))}
      </ul>

      <div className={style.body}>
        <div className="min-w-0">
          {!!open.length && (
            <section>
              <h3 className={style.heading}>What to fix</h3>
              <div className="mt-[12px] divide-y divide-post0-hair border-y border-post0-hair">
                {open.map((check, index) => (
                  <Fix key={check.id} check={check} open={index === 0} />
                ))}
              </div>
            </section>
          )}

          {!!passed.length && (
            <section className={clsx(!!open.length && style.section)}>
              <h3 className={style.heading}>What works</h3>
              <ul className="mt-[12px] divide-y divide-post0-hair border-y border-post0-hair">
                {passed.map((check) => (
                  <li
                    key={check.id}
                    className="flex items-start gap-[14px] py-[14px]"
                  >
                    <Mark status="pass" />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-[600] leading-[20px]">
                        {check.label}
                      </span>
                      <span className="mt-[2px] line-clamp-2 text-[14px] leading-[1.5] text-post0-muted [overflow-wrap:anywhere]">
                        {check.found}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={style.section}>
            <h3 className={style.heading}>Good to know</h3>
            <p className="mt-[4px] text-[14px] text-post0-muted">
              These do not change your score.
            </p>
            <dl className="mt-[12px] divide-y divide-post0-hair border-y border-post0-hair">
              {result.extras.map((extra) => (
                <div
                  key={extra.id}
                  className="grid gap-[2px] py-[14px] text-[14px] leading-[1.5] sm:grid-cols-[150px_1fr] sm:gap-[16px]"
                >
                  <dt className="font-[600]">{extra.label}</dt>
                  <dd className="text-post0-muted">{extra.found}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className={style.aside}>
          <SectionLabel className="mb-[12px]">What AI reads</SectionLabel>
          <Seen seen={result.seen} host={result.host} />
        </aside>
      </div>
    </div>
  );
};

const Reading: FC<{ site: string }> = ({ site }) => (
  <div className="mx-auto max-w-[620px] text-center">
    <p className="text-[16px] text-post0-muted [overflow-wrap:anywhere]">
      Reading {site}
    </p>
    <div className="mx-auto mt-[20px] h-[6px] w-[200px] rounded-full bg-post0-fill-strong motion-safe:animate-pulse" />
  </div>
);

export const SiteCheck: FC<{ initialSite: string }> = ({ initialSite }) => {
  const [address, setAddress] = useState(initialSite);
  const [site, setSite] = useState(initialSite);
  const { data, error, isValidating, mutate } = useSiteCheck(site);
  const result = error ? undefined : data;

  useEffect(() => {
    if (result) {
      window.scrollTo({ top: 0 });
      capturePostHogEvent('site_check_finished', { score: result.score });
    }
  }, [result]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = address
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/$/, '');
    if (!next) {
      return;
    }
    // The result has its own address, so it can be sent to somebody
    window.history.replaceState(null, '', `?site=${encodeURIComponent(next)}`);
    if (next === site) {
      mutate();
      return;
    }
    setSite(next);
  };

  return (
    <>
      <section
        className={clsx(
          'px-6 md:px-12',
          result ? 'pb-[56px] pt-[16px]' : 'pb-[72px] pt-[56px] md:pt-[88px]'
        )}
      >
        <div className="mx-auto max-w-[760px] text-center">
          {/* Once there is a result, it takes the stage */}
          <h1
            className={clsx(
              'font-[700]',
              result
                ? 'text-[20px] leading-[1.3] tracking-[-0.01em]'
                : 'text-[42px] leading-[1.05] tracking-[-0.03em] [text-wrap:balance] md:text-[64px]'
            )}
          >
            Can AI read your website?
          </h1>
          {!result && (
            <p className="mx-auto mt-[20px] max-w-[520px] text-[17px] leading-[1.55] text-post0-muted [text-wrap:balance] md:text-[19px]">
              See what ChatGPT, Claude, Perplexity and Google AI find on your
              site, and what to fix.
            </p>
          )}
          <form
            onSubmit={submit}
            className={clsx(
              'mx-auto flex max-w-[560px] items-center gap-[8px] rounded-full border border-post0-line bg-white p-[6px] shadow-[0_8px_30px_rgba(36,43,46,0.06)] focus-within:border-post0-ink',
              result ? 'mt-[16px]' : 'mt-[36px]'
            )}
          >
            <input
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="url"
              maxLength={500}
              aria-label="Your website address"
              aria-invalid={!!error}
              aria-describedby={error ? 'site-check-error' : undefined}
              placeholder="yoursite.com"
              className="h-[48px] min-w-0 flex-1 bg-transparent ps-[20px] text-[17px] text-post0-ink outline-none placeholder:text-post0-placeholder"
            />
            <button
              type="submit"
              disabled={isValidating}
              className={`inline-flex h-[48px] shrink-0 px-[24px] text-[15px] ${pillPrimaryClassName}`}
            >
              Check
            </button>
          </form>
          {error && !isValidating ? (
            <p
              id="site-check-error"
              role="alert"
              className="mx-auto mt-[20px] max-w-[520px] text-[15px] leading-[1.55] text-post0-accent [overflow-wrap:anywhere]"
            >
              {error.message}
            </p>
          ) : (
            !result && (
              <p className="mt-[18px] text-[14px] text-post0-muted">
                Free. No sign-up.
              </p>
            )
          )}
        </div>
      </section>

      <p role="status" className="sr-only">
        {isValidating
          ? `Reading ${site}`
          : result
          ? `${result.verdict} ${result.score} out of 100, ${
              scoreBand(result.score).name
            }.`
          : ''}
      </p>

      {(isValidating || result) && (
        <section className="px-6 pb-[96px] md:px-12">
          <div className="mx-auto max-w-6xl">
            {result ? (
              <>
                <SiteCheckReport result={result} />
                <div className="mt-[56px] flex flex-wrap items-center gap-[10px]">
                  <Post0CopyButton
                    text={`${
                      POST0_SITE.url
                    }/tools/ai-readiness-checker?site=${encodeURIComponent(
                      site
                    )}`}
                    label="Copy link to this result"
                    className="border-post0-line bg-white hover:bg-post0-hover"
                  />
                  <button
                    type="button"
                    onClick={() => mutate()}
                    className={`inline-flex h-9 px-4 text-sm ${pillOutlineClassName}`}
                  >
                    {isValidating ? 'Checking' : 'Check again'}
                  </button>
                  <span className="text-[14px] text-post0-muted">
                    Checked at{' '}
                    {new Date(result.checkedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    . We read a site again after two minutes.
                  </span>
                </div>
              </>
            ) : (
              <Reading site={site} />
            )}
          </div>
        </section>
      )}
    </>
  );
};
