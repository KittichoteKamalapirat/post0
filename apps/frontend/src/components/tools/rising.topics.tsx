'use client';

import 'reflect-metadata';
import { FC, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { useVariables } from '@post0/react/helpers/variable.context';
import { SelectChevron } from '@post0/react/form/select.chevron';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import {
  SEO_MARKETS,
  SeoMarket,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  NICHE,
  NICHE_LENGTH,
  TREND_PERIODS,
  type TrendPeriod,
} from '@post0/nestjs-libraries/dtos/tools/rising.topics.dto';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import { useRisingTopics } from '@post0/frontend/components/tools/use.tools';
import type {
  RisingTopics,
  Tries,
} from '@post0/frontend/components/tools/tools.types';

const labelClassName = 'block mb-[4px] text-[13px] font-[600] text-post0-muted';
const selectClassName =
  'h-[44px] w-full ps-[16px] pe-[36px] appearance-none cursor-pointer rounded-full bg-white border border-post0-line text-[14px] outline-none focus-visible:ring-2 focus-visible:ring-post0-ink';
const FEW_TOPICS = 5;
const actionClassName = 'inline-flex shrink-0 h-[44px] px-[16px] text-[13px]';

const Topic: FC<{ query: string; growth?: number; breakout?: boolean }> = ({
  query,
  growth,
  breakout,
}) => {
  const t = useT();
  const { createEnabled } = useVariables();
  const search = encodeURIComponent(query);
  const named = useActionLabel(query);
  const write = t('rising_write', 'Write a script');
  const look = t('rising_look', 'See on YouTube');

  return (
    <li className="flex flex-wrap items-center gap-[12px] p-[14px] rounded-[16px] bg-white border border-post0-line">
      <div className="flex-1 min-w-[200px]">
        <p className="text-[16px] leading-[1.4] font-[600] [overflow-wrap:anywhere]">
          {query}
        </p>
        {!!growth && (
          <p className="text-[13px] tabular-nums text-post0-muted">
            {breakout ? (
              <span className="font-[700] text-post0-green-ink">
                {t('rising_breakout', 'Breakout')}
              </span>
            ) : (
              t('rising_growth', '+{{growth}}%', {
                growth: growth.toLocaleString(),
              })
            )}
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-[8px]">
        <a
          href={`https://www.youtube.com/results?search_query=${search}`}
          target="_blank"
          rel="noreferrer"
          aria-label={named(look)}
          className={`${pillOutlineClassName} ${actionClassName}`}
        >
          {look}
        </a>
        {createEnabled && (
          <Link
            href={`/create?format=tips&idea=${search}&write=1`}
            prefetch={false}
            aria-label={named(write)}
            className={`${pillPrimaryClassName} ${actionClassName}`}
          >
            {write}
          </Link>
        )}
      </div>
    </li>
  );
};

export const RisingTopicsFinder: FC<{
  tries: Tries;
  onUsed: (tries: Tries) => void;
  onRefused: () => void;
}> = ({ tries, onUsed, onRefused }) => {
  const t = useT();
  const toaster = useToaster();
  const findTopics = useRisingTopics();
  const [niche, setNiche] = useState('');
  const [market, setMarket] = useState<SeoMarket | ''>('');
  const [period, setPeriod] = useState<TrendPeriod>('90');
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<RisingTopics | null>(null);
  const periods: Record<TrendPeriod, string> = {
    '30': t('rising_30', 'Last 30 days'),
    '90': t('rising_90', 'Last 90 days'),
    '365': t('rising_365', 'Last 12 months'),
  };
  // the topics come in under the form, a screen reader is taken to them
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    resultRef.current?.focus();
  }, [result]);

  const ready = NICHE.test(niche) && !working && tries.left > 0;

  const run = async () => {
    setWorking(true);
    const { data, error } = await findTopics(
      niche,
      period,
      market || undefined
    );
    setWorking(false);
    if (!data) {
      toaster.show(
        error || t('rising_failed', 'Could not find topics. Try again.'),
        'warning'
      );
      // another tab or a teammate may have used today's tries
      onRefused();
      return;
    }
    setResult(data);
    onUsed({ left: data.left, limit: data.limit });
  };

  return (
    <div className="max-w-[760px] mx-auto flex flex-col gap-[28px]">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) {
            void run();
          }
        }}
      >
        <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
          {t('rising_title', 'Find a topic before everyone else')}
        </h2>
        <p className="mb-[20px] text-center text-[15px] text-post0-muted">
          {t(
            'rising_subtitle',
            'See which YouTube searches around your niche are growing right now.'
          )}
        </p>
        <div className="p-[16px] rounded-[18px] bg-white border border-post0-line focus-within:ring-2 focus-within:ring-post0-ink">
          <label htmlFor="rising-niche" className={labelClassName}>
            {t('rising_niche_label', 'What your videos are about')}
          </label>
          <input
            id="rising-niche"
            maxLength={NICHE_LENGTH}
            value={niche}
            onChange={(event) => setNiche(event.target.value)}
            placeholder={t('rising_niche_placeholder', 'tennis serve')}
            className="block w-full h-[32px] bg-transparent text-[17px] outline-none placeholder:text-post0-placeholder"
          />
        </div>
        <div className="mt-[12px] flex flex-wrap items-center gap-[12px]">
          <div className="relative mobile:w-full">
            <select
              aria-label={t('rising_period', 'Period')}
              value={period}
              onChange={(event) => setPeriod(event.target.value as TrendPeriod)}
              className={selectClassName}
            >
              {TREND_PERIODS.map((name) => (
                <option key={name} value={name}>
                  {periods[name]}
                </option>
              ))}
            </select>
            <SelectChevron />
          </div>
          <div className="relative mobile:w-full">
            <select
              aria-label={t('seo_market', 'Country and language')}
              value={market}
              onChange={(event) =>
                setMarket(event.target.value as SeoMarket | '')
              }
              className={selectClassName}
            >
              <option value="">{t('rising_world', 'Worldwide')}</option>
              {Object.entries(SEO_MARKETS).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <SelectChevron />
          </div>
          <span role="status" className="text-[13px] text-post0-muted">
            {tries.left > 0
              ? t(
                  'rising_tries_left',
                  '{{left}} of {{limit}} free searches left today',
                  { left: tries.left, limit: tries.limit }
                )
              : t(
                  'rising_no_tries',
                  'You used all your free searches for today. Come back tomorrow.'
                )}
          </span>
          <button
            type="submit"
            disabled={!ready}
            className={`${pillPrimaryClassName} inline-flex ms-auto h-[44px] px-[20px] text-[14px] mobile:w-full`}
          >
            {working
              ? t('rising_working', 'Reading the trends')
              : t('rising_run', 'Find topics')}
          </button>
        </div>
      </form>
      {result && (
        <div
          ref={resultRef}
          tabIndex={-1}
          className="flex flex-col gap-[12px] outline-none"
        >
          {result.rising.length ? (
            <>
              <div>
                <h3 className="text-[18px] font-[700] [overflow-wrap:anywhere]">
                  {t('rising_results', 'Rising around {{niche}}', {
                    niche: result.niche,
                    interpolation: { escapeValue: false },
                  })}
                </h3>
                <p className="mt-[4px] text-[13px] leading-[1.45] text-post0-muted">
                  {periods[result.period]}.{' '}
                  {t(
                    'rising_note',
                    'Growth in YouTube searches, from Google Trends. Breakout means more than 5,000%.'
                  )}{' '}
                  {t(
                    'rising_look_hint',
                    'Look at YouTube first. If the top videos are old, there is room for yours.'
                  )}
                </p>
              </div>
              <ul className="flex flex-col gap-[10px]">
                {result.rising.map((topic) => (
                  <Topic key={topic.query} {...topic} />
                ))}
              </ul>
              {result.rising.length < FEW_TOPICS && (
                <p className="text-[13px] leading-[1.45] text-post0-muted">
                  {t(
                    'rising_few',
                    'Few searches are growing here. Try a broader word or a longer period.'
                  )}
                </p>
              )}
            </>
          ) : (
            <p className="text-[15px] leading-[1.45] text-post0-muted [overflow-wrap:anywhere]">
              {t(
                'rising_none',
                'No search around {{niche}} is growing enough to show. Try a broader word or a longer period.',
                { niche: result.niche, interpolation: { escapeValue: false } }
              )}
            </p>
          )}
          {result.popular.length > 0 && (
            <>
              <div className="mt-[12px]">
                <h3 className="text-[18px] font-[700]">
                  {t('rising_popular', 'Always popular')}
                </h3>
                <p className="mt-[4px] text-[13px] leading-[1.45] text-post0-muted">
                  {t(
                    'rising_popular_note',
                    'People search for these a lot, but they are not growing fast.'
                  )}
                </p>
              </div>
              <ul className="flex flex-col gap-[10px]">
                {result.popular.map((query) => (
                  <Topic key={query} query={query} />
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
};
