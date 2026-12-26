'use client';

import { Dispatch, FC, SetStateAction, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  RowButton,
  SettingsCard,
  SettingsEmpty,
  SettingsHeader,
  SettingsRow,
  SectionLabel,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { useSeoOverview } from '@post0/frontend/components/seo/use.seo';
import {
  emptyDraft,
  SeoDraft,
  SeoForm,
} from '@post0/frontend/components/seo/seo.form';
import {
  SeoResult,
  useNamedIn,
} from '@post0/frontend/components/seo/seo.result';
import { CreditsLeft } from '@post0/frontend/components/seo/seo.lookups';
import {
  emptyKeywordDraft,
  SeoKeywords,
} from '@post0/frontend/components/seo/seo.keywords';
import {
  emptyRankDraft,
  SeoRanks,
} from '@post0/frontend/components/seo/seo.ranks';
import {
  SeoKeywordInput,
  SeoOverview,
  SeoRankInput,
} from '@post0/frontend/components/seo/seo.types';

const TABS = ['ai', 'keywords', 'ranks'] as const;
type Tab = (typeof TABS)[number];

const History: FC<{
  checks: SeoOverview['checks'];
  onOpen: (id: string) => void;
}> = ({ checks, onOpen }) => {
  const t = useT();
  const namedIn = useNamedIn();
  const summary = ({
    status,
    named,
    answered,
  }: SeoOverview['checks'][number]) => {
    if (status === 'running') {
      return t('seo_running', 'Running');
    }
    if (status === 'failed') {
      return t('seo_state_failed', 'Failed');
    }
    return namedIn(named, answered);
  };

  return (
    <section className="flex flex-col gap-[10px]">
      <SectionLabel className="px-[4px]">
        {t('seo_past_checks', 'Past checks')}
      </SectionLabel>
      {checks.length ? (
        <SettingsCard>
          {checks.map((check) => (
            <SettingsRow
              key={check.id}
              label={
                <span className="[overflow-wrap:anywhere]">{check.brand}</span>
              }
              description={
                <span className="[overflow-wrap:anywhere]">
                  {new Date(check.createdAt).toLocaleDateString(undefined, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {check.domain}
                </span>
              }
            >
              <div className="shrink-0 text-end text-[13px] text-post0-muted mobile:max-w-[120px]">
                {summary(check)}
              </div>
              <RowButton
                aria-label={t(
                  'seo_view_check',
                  'View the check for {{brand}}',
                  {
                    brand: check.brand,
                    // React escapes it already
                    interpolation: { escapeValue: false },
                  }
                )}
                onClick={() => onOpen(check.id)}
              >
                {t('seo_view', 'View')}
              </RowButton>
            </SettingsRow>
          ))}
        </SettingsCard>
      ) : (
        <SettingsEmpty>
          {t('seo_no_checks', 'No checks yet. Your results will show here.')}
        </SettingsEmpty>
      )}
    </section>
  );
};

const AiSearch: FC<{
  opened: string | null;
  draft: SeoDraft;
  setDraft: Dispatch<SetStateAction<SeoDraft>>;
  onOpen: (id: string) => void;
  onBack: () => void;
}> = ({ opened, draft, setDraft, onOpen, onBack }) => {
  const t = useT();
  const { data, error, mutate } = useSeoOverview();

  if (opened) {
    return (
      <SeoResult
        key={opened}
        id={opened}
        onBack={onBack}
        onFinished={() => mutate()}
      />
    );
  }
  if (!data) {
    return error ? (
      <SettingsEmpty>
        <div className="flex flex-col items-center gap-[12px]">
          {t('seo_load_failed', 'Could not load AI search.')}
          <RowButton onClick={() => mutate()}>
            {t('seo_try_again', 'Try again')}
          </RowButton>
        </div>
      </SettingsEmpty>
    ) : (
      <div className="flex flex-col gap-[16px]" aria-busy="true">
        <Skeleton className="h-[40px]" />
        <Skeleton className="h-[120px] rounded-[12px]" />
        <Skeleton className="h-[240px] rounded-[12px]" />
      </div>
    );
  }

  return (
    <>
      <SettingsHeader
        description={t(
          'seo_description_page',
          'See if ChatGPT, Gemini and Google AI Overviews name your brand when people ask them what to buy.'
        )}
        action={<CreditsLeft credits={data.credits} />}
      />
      <SeoForm
        overview={data}
        draft={draft}
        setDraft={setDraft}
        onStarted={(id) => {
          void mutate();
          onOpen(id);
        }}
        onRefused={() => void mutate()}
      />
      <History checks={data.checks} onOpen={onOpen} />
    </>
  );
};

export const Seo: FC = () => {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const tab: Tab = TABS.find((p) => p === params.get('tab')) || 'ai';
  // kept here so the forms are still filled in after looking at a result or
  // another tab
  const [draft, setDraft] = useState<SeoDraft>(emptyDraft);
  const [keywordDraft, setKeywordDraft] =
    useState<SeoKeywordInput>(emptyKeywordDraft);
  const [rankDraft, setRankDraft] = useState<SeoRankInput>(emptyRankDraft);
  const names: Record<Tab, string> = {
    ai: t('seo_menu', 'AI search'),
    keywords: t('seo_tab_keywords', 'Keyword ideas'),
    ranks: t('seo_tab_ranks', 'Google rank'),
  };
  const path = (to: Tab) => (to === 'ai' ? '/seo' : `/seo?tab=${to}`);
  // a stored result of the keyword or rank tab
  const lookups = {
    opened: params.get('lookup'),
    onOpen: (id: string) => router.push(`${path(tab)}&lookup=${id}`),
    onBack: () => router.push(path(tab)),
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="w-full max-w-[880px] flex flex-col gap-[20px]">
        <div
          role="group"
          aria-label={t('seo_tabs', 'SEO tools')}
          className="flex flex-wrap gap-[8px]"
        >
          {TABS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => router.push(path(name))}
              className={clsx(
                tab === name ? pillPrimaryClassName : pillOutlineClassName,
                'inline-flex h-[40px] px-[16px] text-[14px] mobile:h-[44px]'
              )}
            >
              {names[name]}
            </button>
          ))}
        </div>
        {tab === 'ai' && (
          <AiSearch
            opened={params.get('result')}
            draft={draft}
            setDraft={setDraft}
            onOpen={(id) => router.push(`/seo?result=${id}`)}
            onBack={() => router.push('/seo')}
          />
        )}
        {tab === 'keywords' && (
          <SeoKeywords
            draft={keywordDraft}
            setDraft={setKeywordDraft}
            {...lookups}
          />
        )}
        {tab === 'ranks' && (
          <SeoRanks draft={rankDraft} setDraft={setRankDraft} {...lookups} />
        )}
      </div>
    </div>
  );
};
