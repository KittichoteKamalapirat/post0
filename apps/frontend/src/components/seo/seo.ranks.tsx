'use client';

import 'reflect-metadata';
import { Dispatch, FC, SetStateAction, useState } from 'react';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import clsx from 'clsx';
import { Check, Minus, TriangleAlert } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import {
  CloseGlyph,
  RoundButton,
  RowButton,
  SettingsCard,
  SettingsEmpty,
  SettingsHeader,
  SettingsSection,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import {
  CheckSeoRanksDto,
  SEO_MAX_RANK_KEYWORDS,
  SeoRank,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoLookups } from '@post0/frontend/components/seo/use.seo';
import { Problem } from '@post0/frontend/components/seo/seo.form';
import {
  CreditsLeft,
  LoadFailed,
  LookupView,
  marketLabel,
  MarketSelect,
  PastLookups,
  seoDate,
  useStartLookup,
} from '@post0/frontend/components/seo/seo.lookups';
import {
  SeoLookups,
  SeoRankInput,
  SeoRankLookup,
} from '@post0/frontend/components/seo/seo.types';

export const emptyRankDraft: SeoRankInput = {
  domain: '',
  keywords: [''],
  market: 'us',
};

const toRequest = ({ domain, keywords, market }: SeoRankInput) => ({
  domain,
  keywords: keywords.map((p) => p.trim()).filter(Boolean),
  market,
});

// the rules the server applies, by the field and rule that broke
const problems = (body: object) =>
  validateSync(plainToInstance<object, object>(CheckSeoRanksDto, body));

const chipClassName =
  'inline-flex items-center gap-[5px] h-[28px] px-[10px] rounded-full text-[12px] font-[600] whitespace-nowrap';

const Position: FC<{ rank: SeoRank }> = ({ rank }) => {
  const t = useT();
  const { Icon, className, text } = {
    ranked: {
      Icon: Check,
      className: 'bg-emerald-100 text-emerald-800',
      text:
        rank.status === 'ranked'
          ? t('seo_rank_position', 'Position {{position}}', {
              position: rank.position,
            })
          : '',
    },
    not_ranked: {
      Icon: Minus,
      className: 'bg-post0-fill-strong text-post0-ink',
      text:
        rank.status === 'not_ranked' && rank.unread
          ? t('seo_rank_not_found', 'Not found in the top 30')
          : t('seo_rank_missing', 'Not in the top 30'),
    },
    failed: {
      Icon: TriangleAlert,
      className: 'border border-post0-line text-post0-amber',
      text: t('seo_rank_failed', 'Could not check, not charged'),
    },
  }[rank.status];

  return (
    <span className={clsx(chipClassName, className)}>
      <Icon size={13} aria-hidden />
      {text}
    </span>
  );
};

// Titles and addresses are Google's text about other people's pages: shown as
// strings, and linked only when they are web addresses
const Ranked: FC<{ rank: SeoRank }> = ({ rank }) => {
  const t = useT();
  const link = rank.status === 'ranked' ? webUrl(rank.url) : null;

  return (
    <div className="flex flex-col gap-[10px] px-[18px] py-[14px]">
      <div className="flex items-start justify-between gap-[12px] mobile:flex-col mobile:gap-[8px]">
        <h3 className="min-w-0 text-[15px] font-[600] [overflow-wrap:anywhere]">
          {rank.keyword}
        </h3>
        <Position rank={rank} />
      </div>
      {rank.status === 'not_ranked' && !!rank.unread && (
        <p className="text-[13px] leading-[1.45] text-post0-amber">
          {t(
            'seo_rank_unread',
            'We could not read {{count}} results, so this may be wrong.',
            { count: rank.unread }
          )}
        </p>
      )}
      {rank.status === 'ranked' && (
        <div className="text-[13px] leading-[1.45] [overflow-wrap:anywhere]">
          <span className="text-post0-muted">
            {t('seo_rank_page', 'Your page')}
            {': '}
          </span>
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="underline underline-offset-2"
            >
              {rank.title || link}
            </a>
          ) : (
            rank.title ||
            t('seo_rank_no_page', 'Google did not give the page address.')
          )}
        </div>
      )}
      {rank.status !== 'failed' && (
        <div className="flex flex-col gap-[4px] text-[13px] leading-[1.45]">
          <div className="text-post0-muted">
            {t('seo_rank_top', 'First 3 on Google')}
          </div>
          {rank.top.length ? (
            <ol className="flex flex-col gap-[2px]">
              {rank.top.map((site, index) => (
                <li key={index} className="flex gap-[8px]">
                  <span className="text-post0-muted tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-[600]">
                      {site.domain ??
                        t('seo_rank_unreadable', 'Site we could not read')}
                    </span>{' '}
                    <span className="text-post0-muted">{site.title}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p>{t('seo_rank_no_top', 'Google showed no ordinary results.')}</p>
          )}
        </div>
      )}
    </div>
  );
};

const Result: FC<{ lookup: SeoRankLookup }> = ({ lookup }) => {
  const t = useT();
  const { domain, market, keywords } = lookup.input;

  return (
    <>
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[18px] font-[600] [overflow-wrap:anywhere]">
          {domain}
        </h2>
        <p className="text-[13px] text-post0-muted">
          {marketLabel(market)} · {seoDate(lookup.createdAt)} ·{' '}
          {t('seo_keyword_count', '{{count}} keywords', {
            count: keywords.length,
          })}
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
          <SettingsCard>
            {(lookup.result || []).map((rank) => (
              <Ranked key={rank.keyword} rank={rank} />
            ))}
          </SettingsCard>
          <p className="text-[13px] leading-[1.45] text-post0-muted">
            {t(
              'seo_rank_note',
              'We search Google as a desktop visitor in that country. Positions count ordinary results, not ads or other boxes, so your own screen may differ a little.'
            )}
          </p>
        </>
      )}
    </>
  );
};

const NewCheck: FC<{
  data: SeoLookups;
  draft: SeoRankInput;
  setDraft: Dispatch<SetStateAction<SeoRankInput>>;
  onStarted: (id: string) => void;
  onRefresh: () => void;
}> = ({ data, draft, setDraft, onStarted, onRefresh }) => {
  const t = useT();
  const [tried, setTried] = useState(false);
  const { start, starting, startError } = useStartLookup({
    path: '/seo/ranks',
    onStarted: (id) => {
      setTried(false);
      onStarted(id);
    },
    onRefresh,
  });

  const request = toRequest(draft);
  const invalid = tried ? problems(request) : [];
  const wrongKeywords = invalid.find((p) => p.property === 'keywords');
  const cost = request.keywords.length * data.prices.ranks;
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

  const check = () => {
    setTried(true);
    if (!problems(request).length) {
      void start(request);
    }
  };

  // not a <form>: Enter in a field must not spend credits
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsSection title={t('seo_new_rank_check', 'New check')}>
        <div className="grid grid-cols-2 gap-[12px] px-[18px] py-[14px] mobile:grid-cols-1">
          <div className="flex flex-col gap-[6px]">
            <Input
              disableForm
              removeError
              name="rank-domain"
              label="Website"
              translationKey="seo_website"
              aria-label={t('seo_website', 'Website')}
              placeholder="example.com"
              inputMode="url"
              autoCapitalize="none"
              value={draft.domain}
              onChange={(e) =>
                setDraft((d) => ({ ...d, domain: e.target.value }))
              }
            />
            <Problem
              text={
                invalid.some((p) => p.property === 'domain') &&
                t('seo_website_problem', 'Write a website like example.com.')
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

      <SettingsSection title={t('seo_rank_keywords', 'Keywords')}>
        <div className="flex flex-col gap-[10px] px-[18px] py-[14px]">
          <p className="text-[13px] text-post0-muted">
            {t(
              'seo_rank_keywords_hint',
              'Add up to 10 searches you want to be found for.'
            )}
          </p>
          {draft.keywords.map((keyword, index) => (
            <div key={index} className="flex items-center gap-[8px]">
              <div className="flex-1 min-w-0">
                <Input
                  disableForm
                  removeError
                  name={`keyword-${index}`}
                  label=""
                  aria-label={t(
                    'seo_rank_keyword_number',
                    'Keyword {{number}}',
                    { number: index + 1 }
                  )}
                  placeholder={t(
                    'seo_rank_keyword_placeholder',
                    'best meal planner app'
                  )}
                  maxLength={80}
                  value={keyword}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      keywords: d.keywords.map((p, i) =>
                        i === index ? e.target.value : p
                      ),
                    }))
                  }
                />
              </div>
              {draft.keywords.length > 1 && (
                <RoundButton
                  label={t('seo_remove_keyword', 'Remove keyword {{number}}', {
                    number: index + 1,
                  })}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      keywords: d.keywords.filter((_, i) => i !== index),
                    }))
                  }
                >
                  <CloseGlyph />
                </RoundButton>
              )}
            </div>
          ))}
          <Problem
            text={
              !!wrongKeywords &&
              (!request.keywords.length
                ? t('seo_rank_empty', 'Write at least one keyword.')
                : wrongKeywords.constraints?.matches
                ? t(
                    'seo_rank_operator',
                    'Leave out search operators such as site: or intitle:.'
                  )
                : t(
                    'seo_rank_problem',
                    'Each keyword needs 2 to 80 characters, and no two can be the same.'
                  ))
            }
          />
          {draft.keywords.length < SEO_MAX_RANK_KEYWORDS && (
            <div>
              <RowButton
                onClick={() =>
                  setDraft((d) => ({ ...d, keywords: [...d.keywords, ''] }))
                }
              >
                {t('seo_add_keyword', 'Add a keyword')}
              </RowButton>
            </div>
          )}
        </div>
      </SettingsSection>

      <div className="flex items-center gap-[16px] mobile:flex-col mobile:items-stretch mobile:gap-[10px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
          <div
            className={
              cost ? 'text-[14px] font-[600]' : 'text-[13px] text-post0-muted'
            }
            aria-live="polite"
          >
            {cost
              ? t('seo_cost_credits', '{{count}} credits', { count: cost })
              : t('seo_rank_cost_none', 'Add a keyword to see the cost.')}
          </div>
          <div className="text-[13px] text-post0-muted" role="status">
            {starting
              ? t(
                  'seo_checking',
                  'Checking Google. This can take up to a minute.'
                )
              : t(
                  'seo_rank_price_note',
                  'You pay only for the keywords we could check.'
                )}
          </div>
          <Problem text={short || startError} />
        </div>
        <Button
          className="font-[600] shrink-0"
          loading={starting}
          disabled={!!short}
          onClick={check}
        >
          {t('seo_check_rank', 'Check rank')}
        </Button>
      </div>
    </div>
  );
};

export const SeoRanks: FC<{
  draft: SeoRankInput;
  setDraft: Dispatch<SetStateAction<SeoRankInput>>;
  opened: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
}> = ({ draft, setDraft, opened, onOpen, onBack }) => {
  const t = useT();
  const { data, error, mutate } = useSeoLookups('ranks');

  if (opened) {
    return (
      <LookupView
        key={opened}
        id={opened}
        kind="ranks"
        back={t('seo_all_checks', 'All checks')}
        onBack={onBack}
        onFinished={() => mutate()}
      >
        {(lookup) => <Result lookup={lookup as SeoRankLookup} />}
      </LookupView>
    );
  }
  if (!data) {
    return error ? (
      <LoadFailed
        text={t('seo_ranks_load_failed', 'Could not load Google rank.')}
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
          'seo_ranks_description',
          'See where your website shows on Google for the searches you care about.'
        )}
        action={<CreditsLeft credits={data.credits} />}
      />
      <NewCheck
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
        title={t('seo_past_checks', 'Past checks')}
        empty={t(
          'seo_no_checks',
          'No checks yet. Your results will show here.'
        )}
        onOpen={onOpen}
        rows={data.lookups.map((lookup) => {
          const { domain, keywords } = lookup.input as SeoRankInput;
          return {
            id: lookup.id,
            label: domain,
            description: `${seoDate(lookup.createdAt)} · ${keywords.join(
              ', '
            )}`,
            summary:
              lookup.status === 'running'
                ? t('seo_running', 'Running')
                : lookup.status === 'failed'
                ? t('seo_state_failed', 'Failed')
                : t(
                    'seo_rank_summary',
                    '{{ranked}} of {{count}} keywords in the top 30',
                    { ranked: lookup.ranked, count: lookup.delivered }
                  ),
            view: t('seo_view_rank', 'View the rank check for {{domain}}', {
              domain,
              interpolation: { escapeValue: false },
            }),
          };
        })}
      />
    </>
  );
};
