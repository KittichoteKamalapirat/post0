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
  BigNumber,
  BigNumbers,
  Fold,
  Folds,
  foldTextClassName,
  ResultCard,
  ResultHeadline,
  resultRowsClassName,
} from '@post0/frontend/components/design/result';
import { seen, Working } from '@post0/frontend/components/design/working';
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
// the fastest one is on its own, these are the ones under it
const ALSO_RISING = 4;
const FEW_TOPICS = 5;

type RisingTopic = RisingTopics['rising'][number];

const scriptAddress = (query: string) =>
  `/create?format=tips&idea=${encodeURIComponent(query)}&write=1`;
const youtubeAddress = (query: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

const useGrowth = () => {
  const t = useT();
  return ({ growth, breakout }: RisingTopic) =>
    breakout
      ? t('rising_breakout', 'Breakout')
      : t('rising_growth', '+{{growth}}%', { growth: growth.toLocaleString() });
};

const TopicRow: FC<{ query: string; growth?: string }> = ({
  query,
  growth,
}) => {
  const t = useT();
  const { createEnabled } = useVariables();
  const named = useActionLabel(query);

  return (
    <li className="flex items-center gap-[14px] py-[12px]">
      {growth && (
        <span className="shrink-0 min-w-[84px] text-[20px] leading-none font-[700] tracking-[-0.02em] tabular-nums text-post0-score-good">
          {growth}
        </span>
      )}
      <a
        href={youtubeAddress(query)}
        target="_blank"
        rel="noreferrer"
        aria-label={named(t('rising_look', 'See on YouTube'))}
        className="flex-1 min-w-0 text-[16px] leading-[1.35] font-[600] underline-offset-2 hover:underline [overflow-wrap:anywhere]"
      >
        {query}
      </a>
      {createEnabled && (
        <Link
          href={scriptAddress(query)}
          prefetch={false}
          aria-label={named(t('rising_write', 'Write a script'))}
          className={`${pillOutlineClassName} inline-flex shrink-0 h-[44px] px-[18px] text-[14px]`}
        >
          {t('rising_write_short', 'Write')}
        </Link>
      )}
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
  const { createEnabled } = useVariables();
  const growthText = useGrowth();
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
    const { data, error } = await seen(
      findTopics(niche, period, market || undefined)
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

  const [fastest, ...others] = result?.rising ?? [];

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
        {!result && (
          <>
            <h2 className="mb-[8px] text-center text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
              {t('rising_title', 'Find a topic before everyone else')}
            </h2>
            <p className="mb-[20px] text-center text-[15px] text-post0-muted">
              {t(
                'rising_subtitle',
                'See which YouTube searches around your niche are growing right now.'
              )}
            </p>
          </>
        )}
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
            {t('rising_run', 'Find topics')}
          </button>
        </div>
      </form>
      {working && (
        <Working
          steps={[
            t('rising_step_ask', 'Asking Google Trends'),
            t('rising_step_read', 'Reading YouTube searches around it'),
            t('rising_step_sort', 'Finding the ones that grow fastest'),
          ]}
        />
      )}
      {result && !working && (
        <div
          ref={resultRef}
          tabIndex={-1}
          className="flex flex-col gap-[28px] outline-none"
        >
          {fastest ? (
            <>
              <ResultHeadline>
                {t('rising_fastest', '“{{query}}” is growing fastest.', {
                  query: fastest.query,
                  interpolation: { escapeValue: false },
                })}
              </ResultHeadline>
              <BigNumbers>
                <BigNumber
                  value={growthText(fastest)}
                  label={
                    fastest.breakout
                      ? t(
                          'rising_label_breakout',
                          'more than 5,000% more YouTube searches'
                        )
                      : t('rising_label', 'more YouTube searches')
                  }
                  className="text-post0-score-good"
                  // a long number still fits a phone
                  size="text-[clamp(44px,15vw,64px)] sm:text-[96px]"
                />
              </BigNumbers>
              <div className="flex flex-col items-center gap-[14px]">
                {createEnabled && (
                  <Link
                    href={scriptAddress(fastest.query)}
                    prefetch={false}
                    className={`${pillPrimaryClassName} flex w-full max-w-[420px] min-h-[56px] px-[20px] text-[17px]`}
                  >
                    {t('rising_write_about', 'Write a script about it')}
                  </Link>
                )}
                <a
                  href={youtubeAddress(fastest.query)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[15px] font-[600] underline underline-offset-2"
                >
                  {t('rising_look', 'See on YouTube')}
                </a>
              </div>
              {others.length > 0 && (
                <ResultCard title={t('rising_also', 'Also rising')}>
                  <ul className={resultRowsClassName}>
                    {others.slice(0, ALSO_RISING).map((topic) => (
                      <TopicRow
                        key={topic.query}
                        query={topic.query}
                        growth={growthText(topic)}
                      />
                    ))}
                  </ul>
                </ResultCard>
              )}
              {result.rising.length < FEW_TOPICS && (
                <p className="text-center text-[14px] leading-[1.45] text-post0-muted">
                  {t(
                    'rising_few',
                    'Few searches are growing here. Try a broader word or another period.'
                  )}
                </p>
              )}
            </>
          ) : (
            <ResultHeadline>
              {t(
                'rising_none',
                'No search around {{niche}} is growing enough to show. Try a broader word or another period.',
                { niche: result.niche, interpolation: { escapeValue: false } }
              )}
            </ResultHeadline>
          )}
          <Folds>
            {others.length > ALSO_RISING && (
              <Fold
                title={t('rising_more', 'More rising topics')}
                aside={others.length - ALSO_RISING}
              >
                <ul className="divide-y divide-post0-hair">
                  {others.slice(ALSO_RISING).map((topic) => (
                    <TopicRow
                      key={topic.query}
                      query={topic.query}
                      growth={growthText(topic)}
                    />
                  ))}
                </ul>
              </Fold>
            )}
            {result.popular.length > 0 && (
              <Fold
                title={t('rising_popular', 'Always popular')}
                aside={result.popular.length}
              >
                <p className={foldTextClassName}>
                  {t(
                    'rising_popular_note',
                    'People search for these a lot, but they are not growing fast.'
                  )}
                </p>
                <ul className="mt-[6px] divide-y divide-post0-hair">
                  {result.popular.map((query) => (
                    <TopicRow key={query} query={query} />
                  ))}
                </ul>
              </Fold>
            )}
            <Fold
              title={t('how_this_works', 'How this works')}
              aside={periods[result.period]}
            >
              <div className={foldTextClassName}>
                <p>
                  {t(
                    'rising_note',
                    'Growth in YouTube searches, from Google Trends. Breakout means more than 5,000%.'
                  )}
                </p>
                <p>
                  {t(
                    'rising_look_hint',
                    'Look at YouTube first. If the top videos are old, there is room for yours.'
                  )}
                </p>
              </div>
            </Fold>
          </Folds>
        </div>
      )}
    </div>
  );
};
