'use client';

import { Dispatch, FC, SetStateAction, useState } from 'react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useUser } from '@post0/frontend/components/layout/user.context';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  Fold,
  Folds,
  foldTextClassName,
} from '@post0/frontend/components/design/result';
import {
  useSeoOverview,
  useSeoTrends,
} from '@post0/frontend/components/seo/use.seo';
import { SeoTrendCards } from '@post0/frontend/components/seo/seo.overview';
import {
  emptyDraft,
  SeoDraft,
  SeoForm,
} from '@post0/frontend/components/seo/seo.form';
import {
  SeoResult,
  useNamedIn,
} from '@post0/frontend/components/seo/seo.result';
import {
  LoadFailed,
  PastLookups,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { WeeklyScore } from '@post0/frontend/components/seo/seo.weekly';
import { PackReturn } from '@post0/frontend/components/seo/seo.credits';
import {
  emptyKeywordDraft,
  SeoKeywords,
} from '@post0/frontend/components/seo/seo.keywords';
import {
  emptyRankDraft,
  SeoRanks,
} from '@post0/frontend/components/seo/seo.ranks';
import {
  emptySiteDraft,
  SeoSite,
  SeoSiteDraft,
} from '@post0/frontend/components/seo/seo.site';
import {
  SeoKeywordInput,
  SeoOverview,
  SeoRankInput,
} from '@post0/frontend/components/seo/seo.types';

const TABS = ['overview', 'ai', 'keywords', 'ranks', 'site'] as const;
type Tab = (typeof TABS)[number];

// a tab says its name, as where a bare /seo lands depends on the workspace. An
// AI search result names itself, the way the emails link it
const address = (tab: Tab, opened?: { result?: string; lookup?: string }) =>
  `/seo?${new URLSearchParams({
    ...(opened?.result ? {} : { tab }),
    ...opened,
  }).toString()}`;

// on a phone the tabs scroll sideways, and the open one must not be out of sight
const showTab = (pill: HTMLButtonElement | null) =>
  pill?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

const AiSearch: FC<{
  opened: string | null;
  draft: SeoDraft;
  setDraft: Dispatch<SetStateAction<SeoDraft>>;
  onOpen: (id: string) => void;
  onBack: () => void;
}> = ({ opened, draft, setDraft, onOpen, onBack }) => {
  const t = useT();
  const namedIn = useNamedIn();
  const { data, error, mutate } = useSeoOverview();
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
      <LoadFailed
        text={t('seo_load_failed', 'Could not load AI search.')}
        onRetry={() => mutate()}
      />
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
      {!!data.tracker && (
        <WeeklyScore
          tracker={data.tracker}
          credits={data.credits}
          onOpen={onOpen}
          onChanged={() => mutate()}
        />
      )}
      <SeoForm
        overview={data}
        draft={draft}
        setDraft={setDraft}
        onStarted={(id) => {
          void mutate();
          onOpen(id);
        }}
        onRefresh={() => void mutate()}
      />
      <Folds>
        <Fold
          title={t('seo_past_checks', 'Past checks')}
          aside={data.checks.length}
        >
          <PastLookups
            empty={t(
              'seo_no_checks',
              'No checks yet. Your results will show here.'
            )}
            onOpen={onOpen}
            rows={data.checks.map((check) => ({
              id: check.id,
              label: check.brand,
              description: `${seoDate(check.createdAt)} · ${check.domain}`,
              summary: summary(check),
              view: t('seo_view_check', 'View the check for {{brand}}', {
                brand: check.brand,
                // React escapes it already
                interpolation: { escapeValue: false },
              }),
            }))}
          />
        </Fold>
        <Fold title={t('how_this_works', 'How this works')}>
          <div className={foldTextClassName}>
            <p>
              {t(
                'seo_how_form',
                'We ask each assistant your questions, the way a buyer would, and look for your brand and your rivals in the answers. One answer uses one credit.'
              )}
            </p>
          </div>
        </Fold>
      </Folds>
    </>
  );
};

export const Seo: FC = () => {
  // the server knows no workspace, so the page holds itself to it too: the proxy
  // only turns the plain address away. The layout has loaded the user by now
  const user = useUser();
  if (!user?.seoEnabled) {
    notFound();
  }
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  // an AI search result was linked without its tab
  const named: Tab | undefined =
    TABS.find((p) => p === params.get('tab')) ||
    (params.get('result') ? 'ai' : undefined);
  // where a bare /seo lands: the overview once it has something to show. Settled
  // once, so that nothing moves when the first numbers come in
  const [landing, setLanding] = useState<Tab>();
  const { data: trends, error: trendsError } = useSeoTrends(!named && !landing);
  if (!landing && (trends || trendsError)) {
    setLanding(trends?.hasData ? 'overview' : 'ai');
  }
  const tab = named || landing;
  // the payment page sends a buyer back here with the checkout they paid. Kept
  // here, as the address is cleaned once it is answered
  const [bought] = useState(
    () => params.get('pack') === 'success' && params.get('session')
  );
  // kept here so the forms are still filled in after looking at a result or
  // another tab
  const [draft, setDraft] = useState<SeoDraft>(emptyDraft);
  const [keywordDraft, setKeywordDraft] =
    useState<SeoKeywordInput>(emptyKeywordDraft);
  const [rankDraft, setRankDraft] = useState<SeoRankInput>(emptyRankDraft);
  const [siteDraft, setSiteDraft] = useState<SeoSiteDraft>(emptySiteDraft);
  const names: Record<Tab, string> = {
    overview: t('seo_tab_overview', 'Overview'),
    ai: t('seo_tab_ai', 'AI search'),
    keywords: t('seo_tab_keywords', 'Keyword ideas'),
    ranks: t('seo_tab_ranks', 'Google rank'),
    site: t('seo_tab_site', 'Site check'),
  };
  // a stored result of the keyword or rank tab
  const lookups = (name: 'keywords' | 'ranks') => ({
    opened: params.get('lookup'),
    onOpen: (id: string) => router.push(address(name, { lookup: id })),
    onBack: () => router.push(address(name)),
  });

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="w-full max-w-[880px] flex flex-col gap-[20px]">
        <div
          role="group"
          aria-label={t('seo_tabs', 'SEO tools')}
          className="flex flex-wrap gap-[8px] mobile:flex-nowrap mobile:overflow-x-auto mobile:-mx-[12px] mobile:px-[12px] mobile:scroll-px-[12px] mobile:-my-[4px] mobile:py-[4px] mobile:[scrollbar-width:none] mobile:[&::-webkit-scrollbar]:hidden"
        >
          {TABS.map((name) => (
            <button
              key={name}
              ref={tab === name ? showTab : undefined}
              type="button"
              aria-pressed={tab === name}
              onClick={() => router.push(address(name))}
              className={clsx(
                tab === name ? pillPrimaryClassName : pillOutlineClassName,
                'inline-flex shrink-0 whitespace-nowrap h-[40px] px-[16px] text-[14px] mobile:h-[44px] mobile:px-[12px]'
              )}
            >
              {names[name]}
            </button>
          ))}
        </div>
        {!!bought && <PackReturn session={bought} />}
        {!tab && (
          <div aria-busy="true">
            <Skeleton className="h-[240px] rounded-[12px]" />
          </div>
        )}
        {tab === 'overview' && <SeoTrendCards />}
        {tab === 'ai' && (
          <AiSearch
            opened={params.get('result')}
            draft={draft}
            setDraft={setDraft}
            onOpen={(id) => router.push(address('ai', { result: id }))}
            onBack={() => router.push(address('ai'))}
          />
        )}
        {tab === 'keywords' && (
          <SeoKeywords
            draft={keywordDraft}
            setDraft={setKeywordDraft}
            {...lookups('keywords')}
          />
        )}
        {tab === 'ranks' && (
          <SeoRanks
            draft={rankDraft}
            setDraft={setRankDraft}
            {...lookups('ranks')}
          />
        )}
        {tab === 'site' && (
          <SeoSite draft={siteDraft} setDraft={setSiteDraft} />
        )}
      </div>
    </div>
  );
};
