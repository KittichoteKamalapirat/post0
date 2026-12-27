'use client';

import { FC, FormEvent, Fragment, useEffect, useState } from 'react';
import clsx from 'clsx';
import { capturePostHogEvent } from '@post0/frontend/components/layout/posthog.component';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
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

// The color never stands alone, the number says the same
const scoreBand = (score: number) =>
  score >= 90
    ? { name: 'Good', className: 'text-post0-score-good' }
    : score >= 70
    ? { name: 'Fair', className: 'text-post0-score-fair' }
    : score >= 50
    ? { name: 'Weak', className: 'text-post0-score-weak' }
    : { name: 'Poor', className: 'text-post0-score-poor' };

const Fix: FC<{ check: SiteCheckItem }> = ({ check }) => (
  <details className="group">
    <summary className="flex cursor-pointer list-none items-start gap-[14px] rounded-[8px] py-[18px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1">
        <span className="sr-only">{statusName[check.status]}: </span>
        <span className="block text-[17px] font-[600] leading-[22px]">
          {check.label}
        </span>
        <span className="mt-[6px] block text-[15px] leading-[1.5] text-post0-muted [overflow-wrap:anywhere]">
          {check.found}
        </span>
      </span>
      <span className="shrink-0 text-[17px] font-[600] leading-[22px] tabular-nums text-post0-green-ink">
        +{check.max - check.points}
      </span>
      <svg
        viewBox="0 0 12 12"
        fill="none"
        aria-hidden="true"
        className="mt-[5px] h-[12px] w-[12px] shrink-0 text-post0-muted transition-transform group-open:rotate-180 motion-reduce:transition-none"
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
    <div className="pb-[22px]">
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
  <div className="border-t border-post0-hair pt-[20px] [overflow-wrap:anywhere]">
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
        <p className="text-[14px] leading-[1.65] text-post0-muted">No text.</p>
      )}
    </div>
    <p className="mt-[16px] text-[13px] tabular-nums text-post0-muted">
      {seen.words.toLocaleString('en-US')} {seen.words === 1 ? 'word' : 'words'}
    </p>
  </div>
);

// The signed-in app shows the same result in its own narrower column, under its
// own tabs, so there it is in smaller type
const LAYOUTS = {
  page: {
    report: 'mx-auto max-w-[760px]',
    verdict:
      'text-[26px] leading-[1.15] tracking-[-0.02em] sm:text-[34px] mt-[12px]',
    scores: 'mt-[32px] gap-[18px] sm:mt-[44px] sm:gap-[44px]',
    score: 'text-[clamp(64px,22.5vw,88px)] sm:text-[168px]',
    arrow: 'w-[30px] sm:w-[56px]',
    cards: 'mt-[36px] gap-[20px] sm:mt-[48px]',
  },
  panel: {
    report: '',
    verdict: 'text-[20px] leading-[1.3] tracking-[-0.01em]',
    scores: 'mt-[24px] gap-[18px] sm:gap-[28px]',
    score: 'text-[72px]',
    arrow: 'w-[30px]',
    cards: 'mt-[28px] gap-[16px]',
  },
};

export const cardClassName =
  'rounded-[24px] border border-post0-line bg-white p-[20px] sm:px-[32px] sm:py-[28px]';
export const cardTitleClassName = 'text-[20px] font-[700] tracking-[-0.01em]';

const Score: FC<{ score: number; label: string; className: string }> = ({
  score,
  label,
  className,
}) => (
  <p className="flex flex-col items-center gap-[18px]">
    <span
      className={clsx(
        'font-[700] leading-[0.8] tracking-[-0.05em] tabular-nums',
        scoreBand(score).className,
        className
      )}
    >
      {score}
    </span>
    <span className="text-[17px] font-[600]">{label}</span>
  </p>
);

const ACCESS: SiteCheckItem['id'][] = [
  'robots',
  'server',
  'noindex',
  'sitemap',
  'canonical',
];

const CheckGroup: FC<{ title: string; checks: SiteCheckItem[] }> = ({
  title,
  checks,
}) => (
  <div>
    <h4 className="flex items-baseline justify-between gap-[12px] text-[17px] font-[600]">
      {title}
      <span className="shrink-0 text-[15px] font-[400] tabular-nums text-post0-muted">
        {checks.filter((check) => check.status === 'pass').length} of{' '}
        {checks.length}
      </span>
    </h4>
    <ul className="mt-[12px] flex flex-col gap-[10px]">
      {checks.map((check) => (
        <li
          key={check.id}
          className="flex items-start gap-[10px] text-[15px] leading-[20px]"
        >
          <Mark status={check.status} />
          <span className="sr-only">{statusName[check.status]}: </span>
          <span className={clsx(check.status === 'pass' && 'text-post0-muted')}>
            {check.label}
          </span>
        </li>
      ))}
    </ul>
  </div>
);

export const SiteCheckReport: FC<{
  result: SiteCheckResult;
  layout?: keyof typeof LAYOUTS;
}> = ({ result, layout = 'page' }) => {
  const style = LAYOUTS[layout];
  const open = result.checks
    .filter((check) => check.fix)
    .sort((a, b) => b.max - b.points - (a.max - a.points));
  const fixes = open.length === 1 ? '1 fix' : `${open.length} fixes`;

  return (
    <div className={clsx('motion-safe:animate-fadeIn', style.report)}>
      <h2
        className={clsx(
          'mx-auto max-w-[620px] text-center font-[700] [overflow-wrap:anywhere] [text-wrap:balance]',
          style.verdict
        )}
      >
        {/* The site's name has the color of its score */}
        {result.verdict.split(result.host).map((part, index) => (
          <Fragment key={index}>
            {index > 0 && (
              <span className={scoreBand(result.score).className}>
                {result.host}
              </span>
            )}
            {part}
          </Fragment>
        ))}
      </h2>
      <div className={clsx('flex items-center justify-center', style.scores)}>
        <Score
          score={result.score}
          label={open.length ? 'Now' : scoreBand(result.score).name}
          className={style.score}
        />
        {!!open.length && (
          <>
            <svg
              viewBox="0 0 48 24"
              fill="none"
              aria-hidden="true"
              className={clsx(
                'mb-[36px] shrink-0 text-post0-muted',
                style.arrow
              )}
            >
              <path
                d="M2 12h43M36 3l9 9-9 9"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <Score
              score={100}
              label={`After ${fixes}`}
              className={style.score}
            />
          </>
        )}
      </div>

      <div className={clsx('flex flex-col', style.cards)}>
        {!!open.length && (
          <section className={cardClassName}>
            <h3 className={cardTitleClassName}>What to fix</h3>
            <div className="mt-[16px] divide-y divide-post0-hair border-t border-post0-hair">
              {open.map((check) => (
                <Fix key={check.id} check={check} />
              ))}
            </div>
            {!!result.prompt && (
              <div className="mt-[8px] text-center">
                <Post0CopyButton
                  text={result.prompt}
                  label={
                    open.length === 1
                      ? 'Copy prompt to fix it'
                      : `Copy prompt to fix all ${open.length}`
                  }
                  icon={
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      aria-hidden="true"
                      className="me-[12px] h-[20px] w-[20px]"
                    >
                      <rect
                        x="7"
                        y="7"
                        width="10"
                        height="10"
                        rx="2.5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M13 7V5.5A2.5 2.5 0 0 0 10.5 3h-5A2.5 2.5 0 0 0 3 5.5v5A2.5 2.5 0 0 0 5.5 13H7"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  }
                  className={`min-h-[60px] w-full border-post0-ink !text-[18px] ${pillPrimaryClassName}`}
                />
                <p className="mt-[14px] text-[15px] text-post0-muted">
                  Paste it into the AI that works on your site.
                </p>
              </div>
            )}
          </section>
        )}

        <section className={cardClassName}>
          <h3 className={cardTitleClassName}>
            All {result.checks.length} checks
          </h3>
          <div className="mt-[20px] grid gap-x-[48px] gap-y-[28px] sm:grid-cols-2">
            <CheckGroup
              title="Can AI get in?"
              checks={result.checks.filter((c) => ACCESS.includes(c.id))}
            />
            <CheckGroup
              title="Can AI read it?"
              checks={result.checks.filter((c) => !ACCESS.includes(c.id))}
            />
          </div>
          <div className="mt-[28px] border-t border-post0-hair pt-[20px]">
            <h4 className="text-[15px] font-[600]">
              Good to know, but not scored
            </h4>
            <dl className="mt-[6px]">
              {result.extras.map((extra) => (
                <div
                  key={extra.id}
                  className="grid gap-[2px] py-[8px] text-[15px] leading-[1.5] sm:grid-cols-[150px_1fr] sm:gap-[16px]"
                >
                  <dt>{extra.label}</dt>
                  <dd className="text-post0-muted">{extra.found}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={cardClassName}>
          <h3 className={cardTitleClassName}>
            What AI reads without JavaScript
          </h3>
          <div className="mt-[16px]">
            <Seen seen={result.seen} host={result.host} />
          </div>
        </section>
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
                <div className="mx-auto mt-[32px] flex max-w-[760px] flex-wrap items-center gap-[10px]">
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
