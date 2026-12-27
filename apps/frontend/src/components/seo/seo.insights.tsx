'use client';

import { FC } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { escape } from 'lodash';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  pillOutlineClassName,
  RowButton,
  SectionLabel,
  SettingsEmpty,
  SettingsRow,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import { webUrl } from '@post0/frontend/components/inspiration/inspiration.types';
import { useOpenComposer } from '@post0/frontend/components/launches/helpers/use.open.composer';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import { SeoCheck } from '@post0/frontend/components/seo/seo.types';
import type { SeoSiteKind } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// the brands found in answers can run to hundreds, the customer's own and the
// rivals they typed are always shown
const MAX_FOUND = 10;

const useInAnswers = () => {
  const t = useT();
  return (count: number) =>
    t('seo_in_answers', 'in {{count}} answers', { count });
};

const Recommended: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const inAnswers = useInAnswers();
  const { brands } = check.insights;
  const found = brands.filter((p) => p.kind === 'other').slice(0, MAX_FOUND);

  return (
    <SettingsSection title={t('seo_who_ai_recommends', 'Who AI recommends')}>
      {brands
        .filter((p) => p.kind !== 'other' || found.includes(p))
        .map((brand, index) => (
          <div
            key={index}
            className={clsx(brand.kind === 'own' && 'bg-post0-fill')}
          >
            <SettingsRow
              label={
                <span
                  className={clsx(
                    '[overflow-wrap:anywhere]',
                    brand.kind === 'own' && 'font-[700]'
                  )}
                >
                  {brand.kind === 'own'
                    ? t('seo_you', '{{brand}} (you)', {
                        brand: brand.name,
                        // React escapes it already
                        interpolation: { escapeValue: false },
                      })
                    : brand.name}
                </span>
              }
              description={
                brand.kind === 'other'
                  ? t('seo_not_on_rivals_list', 'Not on your rivals list')
                  : undefined
              }
            >
              <div className="shrink-0 text-[14px] text-post0-muted tabular-nums">
                {inAnswers(brand.count)}
              </div>
            </SettingsRow>
          </div>
        ))}
    </SettingsSection>
  );
};

const Sites: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const inAnswers = useInAnswers();
  // an ordinary website needs no tag
  const kinds: Record<Exclude<SeoSiteKind, 'other'>, string> = {
    own: t('seo_site_own', 'Your site'),
    rival: t('seo_site_rival', 'Rival'),
    community: t('seo_site_community', 'Community'),
  };

  return check.insights.sources.length ? (
    <SettingsSection title={t('seo_sites_ai_reads', 'Sites AI reads')}>
      {check.insights.sources.map((site) => {
        const link = webUrl(site.url);
        const title = site.title || t('seo_example_page', 'Example page');
        return (
          <SettingsRow
            key={site.domain}
            label={
              <span className="flex flex-wrap items-center gap-[8px] [overflow-wrap:anywhere]">
                {site.domain}
                {site.kind !== 'other' && (
                  <span
                    className={clsx(
                      'inline-flex items-center h-[22px] px-[8px] rounded-full text-[12px] font-[600] whitespace-nowrap',
                      site.kind === 'own'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-post0-fill-strong text-post0-ink'
                    )}
                  >
                    {kinds[site.kind]}
                  </span>
                )}
              </span>
            }
            description={
              link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="underline underline-offset-2 [overflow-wrap:anywhere]"
                >
                  {title}
                </a>
              ) : (
                title
              )
            }
          >
            <div className="shrink-0 text-[14px] text-post0-muted tabular-nums">
              {inAnswers(site.count)}
            </div>
          </SettingsRow>
        );
      })}
    </SettingsSection>
  ) : null;
};

const Gap: FC<{
  brand: string;
  gap: SeoCheck['insights']['gaps'][number];
  onWrite: (question: string) => void;
}> = ({ brand, gap, onWrite }) => {
  const t = useT();
  const toaster = useToaster();
  const { createEnabled } = useVariables();
  const named = useActionLabel(gap.question);
  const idea = t(
    'seo_post_idea',
    'Answer this question people ask AI: "{{question}}". Show how {{brand}} helps.',
    {
      question: gap.question,
      brand,
      // React escapes it already
      interpolation: { escapeValue: false },
    }
  );
  // the Create page takes 500 characters. The cut can leave half of an emoji,
  // which cannot be written in an address
  const video = `/create?format=tips&idea=${encodeURIComponent(
    idea.slice(0, 500).replace(/\p{Surrogate}/gu, '')
  )}&write=1`;
  const videoText = t('seo_make_video', 'Make a video');
  const copyText = t('seo_copy_post_idea', 'Copy post idea');
  const writeText = t('seo_write_post', 'Write a post');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(idea);
      toaster.show(t('copied', 'Copied'), 'success');
    } catch {
      toaster.show(
        t('copy_failed', 'Could not copy. Select the text instead.'),
        'warning'
      );
    }
  };

  return (
    <li className="min-w-0 flex flex-col gap-[10px] p-[16px] rounded-[12px] bg-white border border-post0-line [overflow-wrap:anywhere]">
      <p className="text-[16px] leading-[1.4] font-[600]">{gap.question}</p>
      {!!gap.brands && (
        <p className="text-[13px] leading-[1.45] text-post0-muted">
          {gap.brands.length
            ? t('seo_named_instead', 'AI named {{brands}} instead', {
                brands: gap.brands.join(', '),
                interpolation: { escapeValue: false },
              })
            : t('seo_named_nobody', 'AI named no brand here.')}
        </p>
      )}
      <div className="flex flex-wrap gap-[8px]">
        {createEnabled && (
          <Link
            href={video}
            prefetch={false}
            aria-label={named(videoText)}
            // a RowButton to the eye, the ::after makes it 44px on phones
            className={`${pillOutlineClassName} relative inline-flex shrink-0 h-[34px] px-[14px] text-[13px] mobile:h-[40px] mobile:after:content-[""] mobile:after:absolute mobile:after:inset-x-0 mobile:after:-inset-y-[3px]`}
          >
            {videoText}
          </Link>
        )}
        <RowButton aria-label={named(copyText)} onClick={() => void copy()}>
          {copyText}
        </RowButton>
        <RowButton
          aria-label={named(writeText)}
          onClick={() => onWrite(gap.question)}
        >
          {writeText}
        </RowButton>
      </div>
    </li>
  );
};

const Gaps: FC<{ check: SeoCheck }> = ({ check }) => {
  const t = useT();
  const compose = useOpenComposer();
  const { gaps } = check.insights;
  // the post starts from the question, not from the idea, which is a note to
  // the writer and could be published by mistake. The composer reads HTML
  const write = (question: string): void => {
    void compose([{ content: escape(question) }]);
  };

  return (
    <section className="flex flex-col gap-[10px]">
      <SectionLabel className="px-[4px]">
        {t('seo_where_missing', 'Where you are missing')}
      </SectionLabel>
      {gaps.length ? (
        <ul className="flex flex-col gap-[10px]">
          {gaps.map((gap) => (
            <Gap
              key={gap.question}
              brand={check.brand}
              gap={gap}
              onWrite={write}
            />
          ))}
        </ul>
      ) : (
        <SettingsEmpty>
          {t(
            'seo_no_gaps',
            'At least one assistant named you for every question.'
          )}
        </SettingsEmpty>
      )}
    </section>
  );
};

export const SeoInsightSections: FC<{ check: SeoCheck }> = ({ check }) =>
  check.insights.score ? (
    <>
      <Recommended check={check} />
      <Sites check={check} />
      <Gaps check={check} />
    </>
  ) : null;
