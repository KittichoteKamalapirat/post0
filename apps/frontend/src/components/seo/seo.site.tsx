'use client';

import 'reflect-metadata';
import { Dispatch, FC, FormEvent, SetStateAction, useState } from 'react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import {
  RowButton,
  SettingsHeader,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import { seen, Working } from '@post0/frontend/components/design/working';
import { SiteCheckReport } from '@post0/frontend/components/post0-site/site-check';
import { SeoWebsiteDto } from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import type { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { useSeoOverview } from '@post0/frontend/components/seo/use.seo';
import { SeoSiteAudit } from '@post0/frontend/components/seo/seo.audit';
import { seoDate } from '@post0/frontend/components/seo/seo.lookups';
import {
  invalidFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';

// A check is something the customer asks for, not data to keep fresh: each press
// asks the server and nothing asks on its own. The page keeps the answer, so a
// look at another tab loses nothing
export type SeoSiteDraft = {
  // null until the customer writes in the field
  typed: string | null;
  // the website of the last press, reading until its answer is in
  asked: string;
  reading: boolean;
  answer: { result: SiteCheckResult } | { problem: string } | null;
};

export const emptySiteDraft: SeoSiteDraft = {
  typed: null,
  asked: '',
  reading: false,
  answer: null,
};

// a result can be on screen long after it was made, so an old one says its day
const checkedAt = (value: string) => {
  const date = new Date(value);
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${seoDate(value)}, ${time}`;
};

export const SeoSite: FC<{
  draft: SeoSiteDraft;
  setDraft: Dispatch<SetStateAction<SeoSiteDraft>>;
}> = ({ draft, setDraft }) => {
  const t = useT();
  const fetch = useFetch();
  const { data: overview } = useSeoOverview();
  const [invalid, setInvalid] = useState(false);
  // until then, the website of the last AI search check
  const address = draft.typed ?? overview?.checks[0]?.domain ?? '';
  const { reading, answer } = draft;
  const result = answer && 'result' in answer ? answer.result : null;
  const problem = answer && 'problem' in answer ? answer.problem : null;

  const failed = () =>
    t('seo_site_failed', 'We could not check this website. Please try again.');

  // the checker says what is wrong with a website in words for its owner
  const why = async (response: Response) =>
    ([400, 422, 429].includes(response.status) &&
      (await serverMessage(response))) ||
    failed();

  const check = async (domain: string) => {
    setDraft((d) => ({
      ...d,
      asked: domain,
      reading: true,
      // what is shown stays up while the same website is read again
      answer: d.asked === domain ? d.answer : null,
    }));
    let next: SeoSiteDraft['answer'];
    try {
      const response = await seen(
        fetch('/seo/site', {
          method: 'POST',
          body: JSON.stringify({ domain }),
        })
      );
      next = response.ok
        ? { result: await response.json() }
        : { problem: await why(response) };
    } catch {
      next = { problem: failed() };
    }
    setDraft((d) => ({ ...d, reading: false, answer: next }));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (reading) {
      return;
    }
    const wrong = !!invalidFields(SeoWebsiteDto, { domain: address }).size;
    setInvalid(wrong);
    if (wrong) {
      return;
    }
    setDraft((d) => ({ ...d, typed: address }));
    void check(address);
  };

  const readingText = t(
    'seo_site_reading',
    'Reading {{site}}. This can take up to half a minute.',
    {
      site: draft.asked,
      // React escapes it already
      interpolation: { escapeValue: false },
    }
  );

  return (
    <>
      <SettingsHeader
        description={t(
          'seo_site_description',
          'See what ChatGPT, Claude, Perplexity and Google AI find on a website, and what to fix.'
        )}
      />
      <form onSubmit={submit} noValidate>
        <SettingsSection title={t('seo_site_new', 'Check a website')}>
          <div className="flex items-end gap-[12px] px-[18px] py-[14px] mobile:flex-col mobile:items-stretch">
            <div className="flex-1 min-w-0">
              <Input
                disableForm
                removeError
                name="site"
                label="Website"
                translationKey="seo_website"
                aria-label={t('seo_website', 'Website')}
                placeholder="example.com"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={address}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, typed: e.target.value }))
                }
              />
            </div>
            <Button type="submit" loading={reading} className="shrink-0">
              {t('seo_check_site', 'Check my site')}
            </Button>
          </div>
          <div className="flex flex-col gap-[2px] px-[18px] py-[12px]">
            <p className="text-[13px] text-post0-muted">
              {t(
                'seo_site_free',
                'Free. We check your home page and keep the result for two minutes.'
              )}
            </p>
            <Problem
              text={
                invalid &&
                t('seo_website_problem', 'Write a website like example.com.')
              }
            />
            <Problem text={!reading && problem} />
          </div>
        </SettingsSection>
      </form>

      <p role="status" className="sr-only">
        {reading
          ? readingText
          : result
          ? `${result.verdict} ${result.score}/100`
          : ''}
      </p>
      {reading && !result && (
        // the status above says it to a screen reader
        <div aria-hidden="true">
          <Working
            steps={[
              t('seo_site_step_open', 'Opening your website'),
              t('seo_site_step_allowed', 'Checking if AI apps are allowed in'),
              t('seo_site_step_read', 'Reading the text they would see'),
            ]}
          />
        </div>
      )}
      {!!result && (
        <div className="flex flex-col gap-[24px]">
          <SiteCheckReport result={result} layout="panel" />
          <div className="flex flex-wrap items-center gap-[10px]">
            <RowButton disabled={reading} onClick={() => check(draft.asked)}>
              {t('seo_site_check_again', 'Check again')}
            </RowButton>
            <span className="text-[13px] text-post0-muted">
              {t(
                'seo_site_checked_at',
                'Checked at {{time}}. We read a site again after two minutes.',
                {
                  time: checkedAt(result.checkedAt),
                  interpolation: { escapeValue: false },
                }
              )}
            </span>
          </div>
        </div>
      )}
      <SeoSiteAudit address={address} />
    </>
  );
};
