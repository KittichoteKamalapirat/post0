'use client';

import 'reflect-metadata';
import { Dispatch, FC, SetStateAction, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import {
  SettingsEmpty,
  SettingsHeader,
  SettingsSection,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  SearchSeoKeywordsDto,
  SeoKeyword,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoLookups } from '@post0/frontend/components/seo/use.seo';
import {
  invalidFields,
  Problem,
} from '@post0/frontend/components/seo/seo.form';
import {
  LoadFailed,
  LookupView,
  marketLabel,
  MarketSelect,
  PastLookups,
  seoDate,
  useStartLookup,
} from '@post0/frontend/components/seo/seo.lookups';
import { CreditsLeft } from '@post0/frontend/components/seo/seo.credits';
import {
  SeoKeywordInput,
  SeoKeywordLookup,
  SeoLookups,
} from '@post0/frontend/components/seo/seo.types';

export const emptyKeywordDraft: SeoKeywordInput = {
  keyword: '',
  market: 'us',
};

const useDifficulty = () => {
  const t = useT();
  return (difficulty: number) =>
    difficulty < 30
      ? t('seo_easy', 'Easy')
      : difficulty < 50
      ? t('seo_medium', 'Medium')
      : t('seo_hard', 'Hard');
};

const Table: FC<{ keywords: SeoKeyword[] }> = ({ keywords }) => {
  const t = useT();
  const word = useDifficulty();
  const none = t('seo_no_data', 'No data');
  const intents: Record<NonNullable<SeoKeyword['intent']>, string> = {
    informational: t('seo_intent_learn', 'Learn'),
    commercial: t('seo_intent_compare', 'Compare'),
    transactional: t('seo_intent_buy', 'Buy'),
    navigational: t('seo_intent_find', 'Find a site'),
  };
  const columns: { name: string; value: (p: SeoKeyword) => string }[] = [
    {
      name: t('seo_col_volume', 'Monthly searches'),
      value: (p) => p.volume.toLocaleString(),
    },
    {
      name: t('seo_col_difficulty', 'Difficulty'),
      value: (p) =>
        p.difficulty === null ? none : `${p.difficulty} ${word(p.difficulty)}`,
    },
    {
      name: t('seo_col_intent', 'Intent'),
      value: (p) => (p.intent ? intents[p.intent] : none),
    },
    {
      name: t('seo_col_cpc', 'Cost per click'),
      value: (p) => (p.cpc === null ? none : `$${p.cpc.toFixed(2)}`),
    },
  ];

  return (
    <div className="bg-white border border-post0-line rounded-[12px]">
      <table className="w-full table-fixed mobile:block">
        <thead className="mobile:hidden">
          <tr className="text-[12px] text-post0-muted border-b border-post0-hair">
            <th
              scope="col"
              className="w-[36%] px-[18px] py-[10px] text-start font-[600]"
            >
              {t('seo_col_keyword', 'Keyword')}
            </th>
            {columns.map((column) => (
              <th
                key={column.name}
                scope="col"
                className="px-[8px] py-[10px] text-start font-[600]"
              >
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-post0-hair mobile:block">
          {keywords.map((row) => (
            <tr
              key={row.keyword}
              className="mobile:block mobile:px-[14px] mobile:py-[12px]"
            >
              <th
                scope="row"
                className="px-[18px] py-[10px] text-start text-[14px] font-[500] [overflow-wrap:anywhere] mobile:block mobile:p-0 mobile:pb-[6px] mobile:font-[600]"
              >
                {row.keyword}
              </th>
              {columns.map((column) => (
                <td
                  key={column.name}
                  className="px-[8px] py-[10px] text-[14px] tabular-nums mobile:flex mobile:justify-between mobile:gap-[12px] mobile:px-0 mobile:py-[2px] mobile:text-[13px]"
                >
                  <span className="hidden mobile:inline text-post0-muted">
                    {column.name}
                  </span>
                  <span>{column.value(row)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const Result: FC<{ lookup: SeoKeywordLookup }> = ({ lookup }) => {
  const t = useT();
  const { keyword, market } = lookup.input;
  const keywords = lookup.result || [];

  return (
    <>
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[18px] font-[600] [overflow-wrap:anywhere]">
          {t('seo_results_for', 'Keywords for {{keyword}}', {
            keyword,
            // React escapes it already
            interpolation: { escapeValue: false },
          })}
        </h2>
        <p className="text-[13px] text-post0-muted">
          {marketLabel(market)} · {seoDate(lookup.createdAt)}
          {!!lookup.credits &&
            ` · ${t('seo_credits_used', '{{count}} credits used', {
              count: lookup.credits,
            })}`}
        </p>
      </div>
      {lookup.status === 'failed' ? (
        <SettingsEmpty>{lookup.error}</SettingsEmpty>
      ) : (
        <>
          <ul className="flex flex-col gap-[4px] text-[13px] leading-[1.45] text-post0-muted">
            <li>
              {t(
                'seo_difficulty_explained',
                'Difficulty, from 0 to 100, is how hard it is to get onto the first page of Google for a keyword.'
              )}
            </li>
            <li>
              {t(
                'seo_intent_explained',
                'Intent is what the searcher most likely wants: to learn something, compare options, buy, or find a site.'
              )}
            </li>
          </ul>
          <Table keywords={keywords} />
        </>
      )}
    </>
  );
};

const Search: FC<{
  data: SeoLookups;
  draft: SeoKeywordInput;
  setDraft: Dispatch<SetStateAction<SeoKeywordInput>>;
  onStarted: (id: string) => void;
  onRefresh: () => void;
}> = ({ data, draft, setDraft, onStarted, onRefresh }) => {
  const t = useT();
  const [tried, setTried] = useState(false);
  const { start, starting, startError } = useStartLookup({
    path: '/seo/keywords',
    onStarted: (id) => {
      setTried(false);
      onStarted(id);
    },
    onRefresh,
  });
  const invalid =
    tried && invalidFields(SearchSeoKeywordsDto, draft).has('keyword');
  const cost = data.prices.keywords;
  const { left } = data.credits;
  const short =
    cost > left &&
    t(
      'seo_short_lookup',
      'This needs {{cost}} credits and you have {{left}}.',
      {
        cost,
        left,
      }
    );

  const search = () => {
    setTried(true);
    if (!invalidFields(SearchSeoKeywordsDto, draft).size) {
      void start(draft);
    }
  };

  // not a <form>: Enter in a field must not spend credits
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsSection title={t('seo_new_search', 'New search')}>
        <div className="grid grid-cols-2 gap-[12px] px-[18px] py-[14px] mobile:grid-cols-1">
          <div className="flex flex-col gap-[6px]">
            <Input
              disableForm
              removeError
              name="seed"
              label="A word or short phrase"
              translationKey="seo_seed"
              aria-label={t('seo_seed', 'A word or short phrase')}
              placeholder={t('seo_seed_placeholder', 'meal planner')}
              maxLength={80}
              value={draft.keyword}
              onChange={(e) =>
                setDraft((d) => ({ ...d, keyword: e.target.value }))
              }
            />
            <Problem
              text={
                invalid && t('seo_seed_problem', 'Write 2 to 80 characters.')
              }
            />
          </div>
          <MarketSelect
            markets={data.markets}
            value={draft.market}
            onChange={(market) => setDraft((d) => ({ ...d, market }))}
          />
        </div>
      </SettingsSection>
      <div className="flex items-center gap-[16px] mobile:flex-col mobile:items-stretch mobile:gap-[10px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
          <div className="text-[14px] font-[600]">
            {t('seo_cost_credits', '{{count}} credits', { count: cost })}
          </div>
          <div className="text-[13px] text-post0-muted" role="status">
            {starting
              ? t('seo_searching', 'Searching. This can take up to a minute.')
              : t(
                  'seo_price_none',
                  'You pay nothing if no keywords come back.'
                )}
          </div>
          <Problem text={short || startError} />
        </div>
        <Button
          className="font-[600] shrink-0"
          loading={starting}
          disabled={!!short}
          onClick={search}
        >
          {t('seo_find_keywords', 'Find keywords')}
        </Button>
      </div>
    </div>
  );
};

export const SeoKeywords: FC<{
  draft: SeoKeywordInput;
  setDraft: Dispatch<SetStateAction<SeoKeywordInput>>;
  opened: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
}> = ({ draft, setDraft, opened, onOpen, onBack }) => {
  const t = useT();
  const { data, error, mutate } = useSeoLookups('keywords');

  if (opened) {
    return (
      <LookupView
        key={opened}
        id={opened}
        kind="keywords"
        back={t('seo_all_searches', 'All searches')}
        onBack={onBack}
        onFinished={() => mutate()}
      >
        {(lookup) => <Result lookup={lookup as SeoKeywordLookup} />}
      </LookupView>
    );
  }
  if (!data) {
    return error ? (
      <LoadFailed
        text={t('seo_keywords_load_failed', 'Could not load keyword ideas.')}
        onRetry={() => mutate()}
      />
    ) : (
      <div className="flex flex-col gap-[16px]" aria-busy="true">
        <Skeleton className="h-[40px]" />
        <Skeleton className="h-[120px] rounded-[12px]" />
        <Skeleton className="h-[160px] rounded-[12px]" />
      </div>
    );
  }

  return (
    <>
      <SettingsHeader
        description={t(
          'seo_keywords_description',
          'Find what people type into Google around a word, and how often.'
        )}
        action={<CreditsLeft credits={data.credits} />}
      />
      <Search
        data={data}
        draft={draft}
        setDraft={setDraft}
        onStarted={(id) => {
          void mutate();
          onOpen(id);
        }}
        onRefresh={() => void mutate()}
      />
      <PastLookups
        title={t('seo_past_searches', 'Past searches')}
        empty={t(
          'seo_no_searches',
          'No searches yet. Your results will show here.'
        )}
        onOpen={onOpen}
        rows={data.lookups.map((lookup) => {
          const { keyword, market } = lookup.input as SeoKeywordInput;
          return {
            id: lookup.id,
            label: keyword,
            description: `${seoDate(lookup.createdAt)} · ${marketLabel(
              market
            )}`,
            summary:
              lookup.status === 'running'
                ? t('seo_running', 'Running')
                : lookup.status === 'failed'
                ? t('seo_no_results', 'No results')
                : t('seo_keyword_count', '{{count}} keywords', {
                    count: lookup.delivered,
                  }),
            view: t('seo_view_search', 'View the search for {{keyword}}', {
              keyword,
              interpolation: { escapeValue: false },
            }),
          };
        })}
      />
    </>
  );
};
