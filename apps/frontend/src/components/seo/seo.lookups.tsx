'use client';

import 'reflect-metadata';
import { FC, ReactNode, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Select } from '@post0/react/form/select';
import {
  RowButton,
  SectionLabel,
  SettingsCard,
  SettingsEmpty,
  SettingsRow,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  SEO_MARKETS,
  SeoLookupKind,
  SeoMarket,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  useMounted,
  useSeoLookup,
} from '@post0/frontend/components/seo/use.seo';
import {
  SeoCredits,
  SeoLookup,
  SeoLookups,
} from '@post0/frontend/components/seo/seo.types';
import { serverMessage } from '@post0/frontend/components/seo/seo.form';

// What the keyword and rank tabs share: both run once, inside the request, and
// keep what they found

export const seoDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

// a stored run can name a market that is no longer offered
export const marketLabel = (market: SeoMarket) =>
  SEO_MARKETS[market]?.label ?? market;

export const CreditsLeft: FC<{ credits: SeoCredits }> = ({
  credits: { left, limit, monthly },
}) => {
  const t = useT();

  return (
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
  );
};

export const LoadFailed: FC<{ text: string; onRetry?: () => void }> = ({
  text,
  onRetry,
}) => {
  const t = useT();

  return (
    <SettingsEmpty>
      <div className="flex flex-col items-center gap-[12px]">
        {text}
        {!!onRetry && (
          <RowButton onClick={onRetry}>
            {t('seo_try_again', 'Try again')}
          </RowButton>
        )}
      </div>
    </SettingsEmpty>
  );
};

export const MarketSelect: FC<{
  markets: SeoLookups['markets'];
  value: SeoMarket;
  onChange: (market: SeoMarket) => void;
}> = ({ markets, value, onChange }) => {
  const t = useT();

  return (
    <Select
      disableForm
      hideErrors
      name="market"
      label="Country and language"
      translationKey="seo_market"
      aria-label={t('seo_market', 'Country and language')}
      value={value}
      onChange={(e) => onChange(e.target.value as SeoMarket)}
    >
      {markets.map((market) => (
        <option key={market.id} value={market.id}>
          {market.label}
        </option>
      ))}
    </Select>
  );
};

export const useStartLookup = ({
  path,
  onStarted,
  onRefresh,
}: {
  path: string;
  onStarted: (id: string) => void;
  onRefresh: () => void;
}) => {
  const t = useT();
  const fetch = useFetch();
  const mounted = useMounted();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // the run may have finished all the same, and was charged if it did
  const unknown = () =>
    t(
      'seo_error_lookup_unknown',
      'Something went wrong. Look at your past results before you try again.'
    );

  const failedStart = async (response: Response) => {
    switch (response.status) {
      case 409:
        return t(
          'seo_error_lookup_credits',
          'You do not have enough credits for this.'
        );
      case 429:
        // the server says which limit it was, in words meant for the customer
        return (
          (await serverMessage(response)) ??
          t('seo_error_busy', 'Please wait a little and try again.')
        );
      case 503:
        return t(
          'seo_error_lookup_unavailable',
          'This is not available right now. Please try again later.'
        );
      case 400:
        return t('seo_error_form', 'Check the form and try again.');
      default:
        return unknown();
    }
  };

  const start = async (body: object) => {
    setStartError(null);
    setStarting(true);
    try {
      const response = await fetch(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (response.ok) {
        const { id } = await response.json();
        // a run takes up to a minute, in which the customer may have left
        if (mounted.current) {
          onStarted(id);
        } else {
          onRefresh();
        }
      } else {
        setStartError(await failedStart(response));
        onRefresh();
      }
    } catch {
      setStartError(unknown());
      onRefresh();
    } finally {
      setStarting(false);
    }
  };

  return { start, starting, startError };
};

export const PastLookups: FC<{
  // left out where the list is in a fold that has the title
  title?: string;
  empty: string;
  rows: {
    id: string;
    label: string;
    description: string;
    summary: string;
    view: string;
  }[];
  onOpen: (id: string) => void;
}> = ({ title, empty, rows, onOpen }) => {
  const t = useT();

  return (
    <section className="flex flex-col gap-[10px]">
      {!!title && <SectionLabel className="px-[4px]">{title}</SectionLabel>}
      {rows.length ? (
        <SettingsCard>
          {rows.map((row) => (
            <SettingsRow
              key={row.id}
              label={
                <span className="[overflow-wrap:anywhere]">{row.label}</span>
              }
              description={
                <span className="line-clamp-2 [overflow-wrap:anywhere]">
                  {row.description}
                </span>
              }
            >
              <div className="shrink-0 text-end text-[13px] text-post0-muted mobile:max-w-[120px]">
                {row.summary}
              </div>
              <RowButton aria-label={row.view} onClick={() => onOpen(row.id)}>
                {t('seo_view', 'View')}
              </RowButton>
            </SettingsRow>
          ))}
        </SettingsCard>
      ) : (
        <SettingsEmpty>{empty}</SettingsEmpty>
      )}
    </section>
  );
};

export const LookupView: FC<{
  id: string;
  kind: SeoLookupKind;
  back: string;
  onBack: () => void;
  onFinished: () => void;
  children: (lookup: SeoLookup) => ReactNode;
}> = ({ id, kind, back, onBack, onFinished, children }) => {
  const t = useT();
  const { data, error, mutate } = useSeoLookup(id);
  // an id of the other tab in the address is no result of this one
  const lookup = data?.kind === kind ? data : undefined;
  const missing = error?.message === '404' || (!!data && !lookup);
  const status = lookup?.status;

  useEffect(() => {
    if (status && status !== 'running') {
      onFinished();
    }
  }, [status]);

  const content = () => {
    if (missing) {
      return (
        <LoadFailed
          text={t('seo_lookup_not_found', 'We could not find this.')}
        />
      );
    }
    if (!lookup) {
      return error ? (
        <LoadFailed
          text={t('seo_lookup_load_failed', 'Could not load this.')}
          onRetry={() => mutate()}
        />
      ) : (
        <div className="flex flex-col gap-[12px]" aria-busy="true">
          <Skeleton className="h-[48px]" />
          <Skeleton className="h-[200px] rounded-[12px]" />
        </div>
      );
    }
    if (lookup.status === 'running') {
      return (
        <SettingsEmpty>
          <span role="status">
            {t(
              'seo_lookup_running',
              'Still working on this. This page updates by itself.'
            )}
          </span>
        </SettingsEmpty>
      );
    }
    return children(lookup);
  };

  return (
    <div className="flex flex-col gap-[20px]">
      <div>
        <RowButton
          onClick={onBack}
          className="inline-flex items-center gap-[6px]"
        >
          <ArrowLeft size={14} aria-hidden className="rtl:rotate-180" />
          {back}
        </RowButton>
      </div>
      {content()}
    </div>
  );
};
