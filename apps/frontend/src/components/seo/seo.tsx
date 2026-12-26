'use client';

import { FC, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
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
import { SeoOverview } from '@post0/frontend/components/seo/seo.types';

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

export const Seo: FC = () => {
  const t = useT();
  const router = useRouter();
  const opened = useSearchParams().get('result');
  const { data, error, mutate } = useSeoOverview();
  // kept here so the form is still filled in after looking at a result
  const [draft, setDraft] = useState<SeoDraft>(emptyDraft);
  const open = (id: string) => router.push(`/seo?result=${id}`);

  const content = () => {
    if (opened) {
      return (
        <SeoResult
          key={opened}
          id={opened}
          onBack={() => router.push('/seo')}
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
    const { left, limit, monthly } = data.credits;
    return (
      <>
        <SettingsHeader
          description={t(
            'seo_description_page',
            'See if ChatGPT, Gemini and Google AI Overviews name your brand when people ask them what to buy.'
          )}
          action={
            <div className="rounded-full bg-post0-fill px-[12px] py-[6px] text-[13px] font-[600] tabular-nums">
              {monthly
                ? t(
                    'seo_credits_month',
                    '{{left}} of {{limit}} credits left this month',
                    { left, limit }
                  )
                : t('seo_credits_once', '{{left}} of {{limit}} credits left', {
                    left,
                    limit,
                  })}
            </div>
          }
        />
        <SeoForm
          overview={data}
          draft={draft}
          setDraft={setDraft}
          onStarted={(id) => {
            void mutate();
            open(id);
          }}
          onRefused={() => void mutate()}
        />
        <History checks={data.checks} onOpen={open} />
      </>
    );
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="w-full max-w-[880px] flex flex-col gap-[20px]">
        {content()}
      </div>
    </div>
  );
};
