'use client';

import 'reflect-metadata';
import {
  Dispatch,
  FC,
  FormEvent,
  RefObject,
  SetStateAction,
  useState,
} from 'react';
import { plainToInstance } from 'class-transformer';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Input } from '@post0/react/form/input';
import { pillPrimaryClassName } from '@post0/frontend/components/design/primitives';
import {
  LoadSeoWebsiteDto,
  SeoMarket,
  SeoPlan,
  SeoSetup,
  SeoTrends,
  SeoVerdicts,
  SeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import {
  invalidFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import { SeoOverview } from '@post0/frontend/components/seo/seo.types';
import {
  UNANSWERED,
  useSentences,
} from '@post0/frontend/components/seo/seo.answers';
import {
  MarketSelect,
  MARKETS,
} from '@post0/frontend/components/seo/seo.lookups';

// the questions of the first AI check, fewer when the credits are short
const FIRST_QUESTIONS = 2;

export type SeoQuestion = 'ai' | 'google' | 'site';

export type SeoFirstRun = {
  // the request being made, null once all of them were
  step: 'site' | 'setup' | 'ai' | 'google' | null;
  // questions whose check is still to be started
  waiting: SeoQuestion[];
  // why no answer is coming for a question
  skipped: Partial<Record<SeoQuestion, string>>;
};

type Start = {
  domain: string;
  market: SeoMarket;
  engines: string[];
  price: ReturnType<typeof firstPrice>;
  skipped: SeoFirstRun['skipped'];
};

// What the credits cover of a first run, by the prices the endpoints charge. The
// website check is free
const firstPrice = (
  { credits, website }: SeoTrends,
  { cost, engines }: SeoOverview
) => {
  const each = engines.length * cost.answer;
  const load = website.enabled ? website.prices.load : 0;
  // one question less rather than no Google numbers
  const fits = (rest: number) =>
    [FIRST_QUESTIONS, 1].find((n) => credits.left >= n * each + rest);
  const questions = fits(load) ?? fits(0) ?? 0;
  const numbers = website.enabled && credits.left - questions * each >= load;

  return {
    questions,
    numbers,
    each,
    load,
    total: questions * each + (numbers ? load : 0),
  };
};

// The first checks of a website, one request after the other to the endpoints
// the tools use, so each charges and refuses as it always does. One that fails
// says why and the others go on. It stops when the page is left
export const useSeoFirstRun = (
  setRun: Dispatch<SetStateAction<SeoFirstRun | null>>,
  refresh: () => Promise<unknown>,
  mounted: RefObject<boolean>
) => {
  const fetch = useFetch();
  const t = useT();

  const post = async <T,>(path: string, body: object, failed: string) => {
    try {
      const response = await fetch(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      return response.ok
        ? { data: (await response.json()) as T }
        : { problem: (await serverMessage(response)) || failed };
    } catch {
      return { problem: failed };
    }
  };

  // whether this question is answered or being answered, by another tab or by
  // this page before it was left. Undefined when that cannot be seen
  const made = async (question: SeoQuestion, domain: string) => {
    try {
      const response = await fetch('/seo/plan');
      if (!response.ok) {
        return undefined;
      }
      const { verdicts }: SeoPlan = await response.json();
      return (
        verdicts.domain ===
          plainToInstance(LoadSeoWebsiteDto, { domain }).domain &&
        !UNANSWERED.includes(verdicts[question].kind)
      );
    } catch {
      return undefined;
    }
  };

  // what comes before a paid request, and it: looked at just before, and left
  // out where it is made already. Gives why there is no answer, if so
  const unless = async (
    question: SeoQuestion,
    domain: string,
    unseen: string,
    start: () => Promise<string | undefined>
  ) => {
    const found = mounted.current ? await made(question, domain) : true;
    if (found === undefined) {
      return unseen;
    }
    return found || !mounted.current ? undefined : start();
  };

  const on = (step: SeoFirstRun['step']) =>
    setRun((run) => run && { ...run, step });
  // the start of a question is over, whether it was made or not. Read first, so
  // the answer goes from waiting to what the server says
  const over = async (question: SeoQuestion, problem?: string) => {
    await refresh();
    setRun(
      (run) =>
        run && {
          ...run,
          waiting: run.waiting.filter((p) => p !== question),
          skipped: problem
            ? { ...run.skipped, [question]: problem }
            : run.skipped,
        }
    );
  };

  return async ({ domain, market, engines, price, skipped }: Start) => {
    setRun({
      step: 'site',
      waiting: [
        'site',
        ...(price.questions ? (['ai'] as const) : []),
        ...(price.numbers ? (['google'] as const) : []),
      ],
      skipped,
    });

    const site = await post(
      '/seo/audits',
      { domain },
      t(
        'seo_first_site_failed',
        'We could not check your website. Try it in Site check.'
      )
    );
    await over('site', site.problem);

    if (price.questions) {
      const unseen = t(
        'seo_first_unseen_ai',
        'We could not see what you already have, so we did not ask AI. Try it in AI search.'
      );
      const problem = await unless('ai', domain, unseen, async () => {
        const failed = t(
          'seo_first_ai_failed',
          'We could not ask AI. Try it in AI search.'
        );
        on('setup');
        const setup = await post<SeoSetup>('/seo/setup', { domain }, failed);
        if (!setup.data) {
          // its refusals are about the form it fills in, which is not on this
          // screen
          return t(
            'seo_first_no_questions',
            'We could not get questions from your website, so we did not ask AI.'
          );
        }
        const { brand, questions, competitors } = setup.data;
        if (!brand || !questions.length) {
          return t(
            'seo_first_no_brand',
            'We could not tell your brand and questions from your website. Start the check in AI search.'
          );
        }
        return unless('ai', domain, unseen, async () => {
          on('ai');
          const check = await post(
            '/seo/checks',
            {
              brand,
              domain,
              competitors,
              questions: questions.slice(0, price.questions),
              engines,
            },
            failed
          );
          return check.problem;
        });
      });
      await over('ai', problem);
    }

    if (price.numbers) {
      const unseen = t(
        'seo_first_unseen_google',
        'We could not see what you already have, so we did not load your Google numbers.'
      );
      const problem = await unless('google', domain, unseen, async () => {
        on('google');
        const load = await post(
          '/seo/overview/site',
          { domain, market },
          t(
            'seo_overview_load_numbers_failed',
            'We could not load your website numbers. Try again.'
          )
        );
        return load.problem;
      });
      await over('google', problem);
    }
    on(null);
  };
};

// Only the website and its country, and what checking it costs
export const SeoFirstVisit: FC<{
  data: SeoTrends;
  // what is stored, which may say that all that was tried failed
  verdicts: SeoVerdicts;
  // the price of an AI answer and who is asked, undefined while it is read
  checks: SeoOverview | undefined;
  // why a run just pressed started nothing
  problems: SeoFirstRun['skipped'] | undefined;
  onStart: (start: Start) => void;
}> = ({ data, verdicts, checks, problems, onStart }) => {
  const t = useT();
  const sentences = useSentences();
  // this page is all there is then, so it says why
  const failures = [
    verdicts.ai.kind === 'failed' && sentences.ai(verdicts.ai),
    verdicts.google.kind === 'failed' && sentences.google(verdicts.google),
    verdicts.site.kind === 'failed' && sentences.site(verdicts.site),
  ].flatMap((said) => (said ? [said.join(' ')] : []));
  const [typed, setTyped] = useState<string | null>(null);
  const [chosen, setChosen] = useState<SeoMarket | null>(null);
  const [tried, setTried] = useState(false);
  const { suggested } = data.website;
  const domain = typed ?? verdicts.domain ?? suggested?.domain ?? '';
  const market = chosen ?? suggested?.market ?? 'us';
  const invalid = tried && !!invalidFields(SeoWebsiteDto, { domain }).size;
  const price = checks && firstPrice(data, checks);
  const { left, monthly, extra } = data.credits;

  const skipped: SeoFirstRun['skipped'] = {};
  if (price && !price.questions) {
    skipped.ai = t(
      'seo_first_short_ai',
      'Not enough credits to ask AI: it needs {{cost}}, so we skip it.',
      { cost: price.each }
    );
  }
  if (price && !price.numbers) {
    skipped.google = data.website.enabled
      ? t(
          'seo_first_short_google',
          'Not enough credits for your Google numbers: they need {{cost}}, so we skip them.',
          { cost: price.load }
        )
      : t(
          'seo_first_no_google',
          'Google numbers are not available right now, so we skip them.'
        );
  }

  const costs = () => {
    const values = { cost: price!.total, count: left };
    if (!price!.total) {
      return t(
        'seo_first_cost_free',
        'Takes a few minutes. The website check is free.'
      );
    }
    // bought credits neither renew nor are free
    if (extra) {
      return t(
        'seo_first_cost',
        'Takes a few minutes. Uses up to {{cost}} of your {{count}} credits.',
        values
      );
    }
    return monthly
      ? t(
          'seo_first_cost_month',
          'Takes a few minutes. Uses up to {{cost}} of your {{count}} credits this month.',
          values
        )
      : t(
          'seo_first_cost_once',
          'Takes a few minutes. Uses up to {{cost}} of your {{count}} free credits.',
          values
        );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (price && !invalidFields(SeoWebsiteDto, { domain }).size) {
      onStart({
        domain,
        market,
        engines: checks!.engines.map((p) => p.id),
        price,
        skipped,
      });
    }
  };

  return (
    <div className="w-full max-w-[520px] mx-auto flex flex-col gap-[16px] py-[32px] mobile:py-[12px]">
      <h1 className="text-[28px] leading-[1.2] font-[700] tracking-[-0.01em] text-post0-ink">
        {t('seo_first_title', 'Three questions about your website')}
      </h1>
      <p className="text-[15px] leading-[1.5] text-post0-muted">
        {t(
          'seo_first_intro',
          'Does AI recommend you? Does Google show you? Is your website healthy? We answer all three.'
        )}
      </p>
      <form onSubmit={submit} noValidate className="flex flex-col gap-[12px]">
        <Input
          disableForm
          removeError
          name="website"
          label="Your website"
          translationKey="seo_first_website"
          aria-label={t('seo_first_website', 'Your website')}
          placeholder="example.com"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={domain}
          onChange={(e) => setTyped(e.target.value)}
        />
        <Problem
          text={
            invalid &&
            t('seo_website_problem', 'Write a website like example.com.')
          }
        />
        {/* only the Google numbers are of one country */}
        {data.website.enabled && (!price || price.numbers) && (
          <MarketSelect
            markets={MARKETS}
            value={market}
            onChange={setChosen}
            title={{ key: 'seo_first_country', text: 'Check Google in' }}
          />
        )}
        <button
          type="submit"
          disabled={!price}
          className={`${pillPrimaryClassName} flex min-h-[48px] px-[20px] text-[15px]`}
        >
          {t('seo_first_start', 'Check my website')}
        </button>
      </form>
      {!!price && (
        <div className="flex flex-col gap-[6px] text-[13px] leading-[1.5] text-post0-muted">
          <p>{costs()}</p>
          {price.questions > 0 && price.questions < FIRST_QUESTIONS && (
            <p>
              {t(
                'seo_first_fewer',
                'Your credits cover {{count}} AI question instead of {{of}}.',
                { count: price.questions, of: FIRST_QUESTIONS }
              )}
            </p>
          )}
          {!problems &&
            Object.entries(skipped).map(([question, why]) => (
              <p key={question}>{why}</p>
            ))}
        </div>
      )}
      {(problems ? Object.values(problems) : failures).map((why) => (
        <Problem key={why} text={why} />
      ))}
    </div>
  );
};
