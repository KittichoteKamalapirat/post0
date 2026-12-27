'use client';

import { FC, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { capturePostHogEvent } from '@post0/frontend/components/layout/posthog.component';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
} from '@post0/frontend/components/design/primitives';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import {
  POST0_FREE,
  POST0_SITE,
} from '@post0/frontend/components/post0-site/post0-site.config';
import {
  AI_RECOMMEND_UNAVAILABLE,
  useAiRecommendResult,
  useAskAiRecommend,
} from '@post0/frontend/components/post0-site/use.ai.recommend';
import {
  AI_RECOMMEND_BRAND_MAX,
  AI_RECOMMEND_QUESTION_MAX,
  AI_RECOMMEND_SHARED_SITE,
  aiRecommendHost,
  aiRecommendOwnNames,
  aiRecommendQuestionProblem,
  AiRecommendResult,
  aiRecommendSharedSite,
  aiRecommendTextProblem,
} from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';

const cardClassName =
  'rounded-[24px] border border-post0-line bg-white p-[20px] sm:px-[32px] sm:py-[28px]';
const cardTitleClassName = 'text-[20px] font-[700] tracking-[-0.01em]';

const EXAMPLES = [
  'What is the best app to schedule TikTok videos?',
  'Which invoicing software is best for freelancers?',
  'What is a good project tool for a small team?',
];
const BAD_SITE = 'Enter a website address, like example.com.';
const KINDS: Partial<
  Record<AiRecommendResult['sources'][number]['kind'], string>
> = { own: 'Your site', community: 'Community' };

const fieldClassName =
  'h-[48px] w-full bg-transparent px-[18px] text-[17px] text-post0-ink outline-none placeholder:text-post0-placeholder';
const rowsClassName =
  'mt-[16px] divide-y divide-post0-hair border-t border-post0-hair';
const rowClassName = 'flex items-baseline gap-[12px] py-[12px] text-[16px]';
const emptyClassName = 'mt-[12px] text-[15px] leading-[1.6] text-post0-muted';

const Divider = () => (
  <div className="mx-[14px] border-t border-post0-hair" aria-hidden="true" />
);

// the host of what is typed, as the server reads it, or nothing
const hostOf = (address: string) => {
  try {
    return aiRecommendHost(
      new URL(
        /^[a-z][a-z0-9+.-]*:\/\//i.test(address)
          ? address
          : `https://${address}`
      ).hostname
    );
  } catch {
    return '';
  }
};

// a plain "acme.com" is called "acme". The server reads longer addresses, and
// the name of a shared site is nobody's
const labelOf = (address: string) => {
  const host = hostOf(address);
  const [label, end, more] = host.split('.');
  return end && !more && !aiRecommendSharedSite(host) ? label : '';
};

const verdictOf = (result: AiRecommendResult) => {
  const who = aiRecommendSharedSite(result.site) ? 'you' : result.site;
  return result.named === null
    ? `We could not tell if ChatGPT named ${who}`
    : `ChatGPT ${result.named ? 'named' : 'did not name'} ${who}`;
};

const Brands: FC<{ result: AiRecommendResult }> = ({ result }) => {
  if (!result.brands) {
    return (
      <p className={emptyClassName}>
        We could not list the brands in this answer. The answer is below.
      </p>
    );
  }
  return (
    <ol aria-label="Brands it named" className={rowsClassName}>
      {result.brands.map((item, index) => (
        <li
          key={item.name}
          className={clsx(rowClassName, item.own && 'font-[700]')}
        >
          <span className="w-[24px] shrink-0 tabular-nums text-post0-muted">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {item.name}
          </span>
          {item.own && (
            <span className="shrink-0 rounded-full bg-post0-ink px-[10px] text-[12px] font-[600] leading-[22px] text-white">
              You
            </span>
          )}
        </li>
      ))}
      {!result.named && !result.brands.some((item) => item.own) && (
        <li className={clsx(rowClassName, 'text-post0-accent')}>
          <span className="w-[24px] shrink-0">–</span>
          <span className="min-w-0 flex-1 font-[700] [overflow-wrap:anywhere]">
            {result.brand}
          </span>
          <span className="shrink-0 text-[14px] font-[600]">Not named</span>
        </li>
      )}
    </ol>
  );
};

const Sources: FC<{ result: AiRecommendResult }> = ({ result }) => {
  if (!result.sources.length) {
    return (
      <p className={emptyClassName}>It gave no sources for this answer.</p>
    );
  }
  return (
    <ul aria-label="Sites it read" className={rowsClassName}>
      {result.sources.map((item) => (
        <li key={item.domain} className={rowClassName}>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {item.domain}
          </span>
          {KINDS[item.kind] && (
            <span className="shrink-0 text-[14px] text-post0-muted">
              {KINDS[item.kind]}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
};

// The weekly check is sold only where it is on. Elsewhere, what Post0 does for
// everyone
const CallToAction: FC<{ weekly: boolean }> = ({ weekly }) => (
  <section className="border-t border-post0-line px-6 py-[88px] text-center md:px-12">
    <h2 className="mx-auto max-w-[560px] text-[32px] font-[700] leading-[1.15] tracking-[-0.02em] md:text-[40px]">
      {weekly
        ? 'Answers change. Check every week.'
        : 'Now give people something to find.'}
    </h2>
    <p className="mx-auto mt-[16px] max-w-[480px] text-[17px] leading-[1.55] text-post0-muted">
      {weekly
        ? `${POST0_SITE.name} can ask your questions every week and show who gets named.`
        : `${POST0_SITE.name} posts one video to TikTok, Instagram, YouTube and more. Your first ${POST0_FREE.videosPerMonth} videos each month are free.`}
    </p>
    <Link
      href="/auth"
      className={`mt-[28px] inline-flex h-[46px] px-6 text-sm ${pillPrimaryClassName}`}
    >
      Try Post0 free
    </Link>
  </section>
);

export const AiRecommend: FC<{
  initialId: string;
  initialBrand: string;
  weekly: boolean;
  children: ReactNode;
}> = ({ initialId, initialBrand, weekly, children }) => {
  const [site, setSite] = useState('');
  const [question, setQuestion] = useState('');
  const [brand, setBrand] = useState(initialBrand);
  const [naming, setNaming] = useState(!!initialBrand);
  // the result on screen, and the name it is read for
  const [id, setId] = useState(initialId);
  const [name, setName] = useState(initialBrand);
  const [sending, setSending] = useState(false);
  const [refused, setRefused] = useState('');
  const questionField = useRef<HTMLInputElement>(null);
  // a check asked here is counted, a link somebody opened is not
  const askedHere = useRef('');
  const ask = useAskAiRecommend(weekly);
  const { data, error } = useAiRecommendResult(id, name);

  const done = data?.status === 'done' ? data : undefined;
  const asking = sending || (data?.status === 'pending' && !error);
  const opening = !!id && !data && !error && !sending;
  const problem =
    refused ||
    error?.message ||
    (data?.status === 'failed' ? AI_RECOMMEND_UNAVAILABLE : '');
  const siteWrong = refused === BAD_SITE;
  const brandWrong =
    refused === AI_RECOMMEND_SHARED_SITE ||
    (!!refused && refused === aiRecommendTextProblem(brand));
  const questionWrong =
    !!refused &&
    refused ===
      aiRecommendQuestionProblem(
        question,
        aiRecommendOwnNames(labelOf(site), brand.trim())
      );

  // a shared link opens with the form saying what its result is about
  useEffect(() => {
    if (data && !site && !question) {
      setSite(data.site);
      setQuestion(data.question);
      // a shared site says nothing without the name
      if (aiRecommendSharedSite(data.site)) {
        setBrand(data.brand);
        setNaming(true);
      }
    }
  }, [data?.id]);

  useEffect(() => {
    if (done) {
      window.scrollTo({ top: 0 });
      if (done.id === askedHere.current) {
        capturePostHogEvent('ai_recommend_finished', { named: done.named });
      }
    }
  }, [done?.id]);

  // The result has its own address, so it can be sent to somebody
  const queryFor = (result: string, called: string) =>
    `?id=${result}${called ? `&brand=${encodeURIComponent(called)}` : ''}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) {
      return;
    }
    const typed = {
      site: site.trim(),
      question: question.trim(),
      brand: brand.trim(),
    };
    const unshowable =
      aiRecommendTextProblem(typed.brand) ||
      (!typed.brand && aiRecommendSharedSite(hostOf(typed.site))
        ? AI_RECOMMEND_SHARED_SITE
        : null);
    if (unshowable) {
      setRefused(unshowable);
      if (unshowable === AI_RECOMMEND_SHARED_SITE) {
        setNaming(true);
      }
      return;
    }
    // only the name changed: the kept answer is read again, which costs nothing
    if (
      done &&
      typed.brand !== name &&
      typed.question === done.question &&
      hostOf(typed.site) === done.site
    ) {
      setRefused('');
      setName(typed.brand);
      window.history.replaceState(null, '', queryFor(done.id, typed.brand));
      return;
    }
    const wrong = /[^\s.]\.[^\s.]/.test(typed.site)
      ? aiRecommendQuestionProblem(
          typed.question,
          aiRecommendOwnNames(labelOf(typed.site), typed.brand)
        )
      : BAD_SITE;
    setRefused(wrong || '');
    if (wrong) {
      return;
    }
    setSending(true);
    const answer = await ask({
      site: typed.site,
      question: typed.question,
      ...(typed.brand && { brand: typed.brand }),
    });
    setSending(false);
    if ('error' in answer) {
      setRefused(answer.error);
      return;
    }
    askedHere.current = answer.data.id;
    setId(answer.data.id);
    setName(typed.brand);
    window.history.replaceState(
      null,
      '',
      queryFor(answer.data.id, typed.brand)
    );
  };

  const invalid = problem ? 'ai-recommend-error' : undefined;

  return (
    <>
      <section
        className={clsx(
          'px-6 md:px-12',
          done ? 'pb-[40px] pt-[16px]' : 'pb-[72px] pt-[56px] md:pt-[88px]'
        )}
      >
        <div className="mx-auto max-w-[760px] text-center">
          {/* Once there is a result, it takes the stage */}
          <h1
            className={clsx(
              'font-[700]',
              done
                ? 'text-[20px] leading-[1.3] tracking-[-0.01em]'
                : 'text-[42px] leading-[1.05] tracking-[-0.03em] [text-wrap:balance] md:text-[64px]'
            )}
          >
            Does ChatGPT recommend you?
          </h1>
          {!done && (
            <p className="mx-auto mt-[20px] max-w-[520px] text-[17px] leading-[1.55] text-post0-muted [text-wrap:balance] md:text-[19px]">
              Ask it what a buyer would ask. See if it names you, and who it
              names instead.
            </p>
          )}
          <form
            onSubmit={submit}
            className={clsx(
              'mx-auto max-w-[560px] rounded-[28px] border border-post0-line bg-white p-[6px] text-start shadow-[0_8px_30px_rgba(36,43,46,0.06)] focus-within:border-post0-ink',
              done ? 'mt-[16px]' : 'mt-[36px]'
            )}
          >
            <input
              value={site}
              onChange={(event) => setSite(event.target.value)}
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="url"
              maxLength={500}
              aria-label="Your website address"
              aria-invalid={siteWrong}
              aria-describedby={invalid}
              placeholder="yoursite.com"
              className={fieldClassName}
            />
            <Divider />
            {naming && (
              <>
                <input
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  type="text"
                  // shown by a press on "Not your name?", which is where to type
                  autoFocus={!initialBrand}
                  maxLength={AI_RECOMMEND_BRAND_MAX}
                  aria-label="Your brand name"
                  aria-invalid={brandWrong}
                  aria-describedby={invalid}
                  placeholder="Your brand name"
                  className={fieldClassName}
                />
                <Divider />
              </>
            )}
            <div className="flex flex-col gap-[6px] pt-[6px] sm:flex-row sm:items-center sm:gap-[8px]">
              <input
                ref={questionField}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                type="text"
                maxLength={AI_RECOMMEND_QUESTION_MAX}
                aria-label="The question a buyer would ask"
                aria-invalid={questionWrong}
                aria-describedby={invalid}
                placeholder="What would a buyer ask?"
                className={clsx(fieldClassName, 'min-w-0 sm:flex-1')}
              />
              <button
                type="submit"
                disabled={asking}
                className={`inline-flex h-[48px] shrink-0 px-[24px] text-[15px] ${pillPrimaryClassName}`}
              >
                Check
              </button>
            </div>
          </form>
          {problem ? (
            <p
              id="ai-recommend-error"
              role="alert"
              className="mx-auto mt-[20px] max-w-[520px] text-[15px] leading-[1.55] text-post0-accent [overflow-wrap:anywhere]"
            >
              {problem}
            </p>
          ) : (
            !done &&
            !asking &&
            !opening && (
              <p className="mt-[18px] text-[14px] text-post0-muted">
                Free. No sign-up. Leave your own name out of the question.
              </p>
            )
          )}
          {!id && !sending && (
            <ul
              aria-label="Example questions"
              className="mx-auto mt-[24px] flex max-w-[640px] flex-wrap justify-center gap-[8px]"
            >
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <button
                    type="button"
                    onClick={() => {
                      setQuestion(example);
                      questionField.current?.focus();
                    }}
                    className={`inline-flex min-h-[36px] px-4 py-[6px] text-sm ${pillOutlineClassName}`}
                  >
                    {example}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(asking || opening) && (
            <div className="mt-[32px]">
              <p className="mx-auto max-w-[520px] text-[16px] leading-[1.55] text-post0-muted">
                {asking
                  ? 'ChatGPT is writing its answer. This usually takes under a minute, sometimes two.'
                  : 'Opening the result'}
              </p>
              <div className="mx-auto mt-[20px] h-[6px] w-[200px] rounded-full bg-post0-fill-strong motion-safe:animate-pulse" />
            </div>
          )}
        </div>
      </section>

      <p role="status" className="sr-only">
        {asking
          ? 'Asking ChatGPT'
          : opening
          ? 'Opening the result'
          : done
          ? verdictOf(done)
          : ''}
      </p>

      {done && (
        <section className="px-6 pb-[96px] md:px-12">
          <div className="mx-auto max-w-[760px] motion-safe:animate-fadeIn">
            <h2 className="text-center text-[32px] font-[700] leading-[1.1] tracking-[-0.02em] [overflow-wrap:anywhere] [text-wrap:balance] sm:text-[48px]">
              {verdictOf(done)}
            </h2>
            <p className="mt-[16px] text-center text-[13px] text-post0-muted">
              The question a visitor asked
            </p>
            <p className="mx-auto mt-[4px] max-w-[560px] text-center text-[17px] leading-[1.5] [overflow-wrap:anywhere] [text-wrap:balance]">
              “{done.question}”
            </p>
            <p className="mt-[10px] text-center text-[14px] leading-[1.6] text-post0-muted [overflow-wrap:anywhere]">
              {/* a typed name, maybe by whoever made the link, not a finding */}
              <span>
                {name
                  ? `Looked for: ${done.brand}`
                  : `We looked for the name “${done.brand}”${
                      aiRecommendSharedSite(done.site)
                        ? ''
                        : ` and for ${done.site}`
                    }.`}
              </span>
              {!naming && (
                <button
                  type="button"
                  onClick={() => setNaming(true)}
                  className="ms-[6px] min-h-[24px] rounded-[4px] underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
                >
                  Not your name?
                </button>
              )}
            </p>

            <div className="mt-[36px] flex flex-col gap-[20px] sm:mt-[48px]">
              <section className={cardClassName}>
                <h3 className={cardTitleClassName}>Brands it named</h3>
                <Brands result={done} />
              </section>
              <section className={cardClassName}>
                <h3 className={cardTitleClassName}>Sites it read</h3>
                <Sources result={done} />
              </section>
              <section className={cardClassName}>
                <h3 className={cardTitleClassName}>
                  ChatGPT’s answer on{' '}
                  {new Date(done.checkedAt).toLocaleDateString('en-US', {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </h3>
                <blockquote className="mt-[16px] whitespace-pre-line border-s-2 border-post0-line ps-[16px] text-[15px] leading-[1.65] [overflow-wrap:anywhere]">
                  {done.excerpt}
                </blockquote>
                {done.excerpt.endsWith('…') && (
                  <p className="mt-[12px] text-[13px] text-post0-muted">
                    Only the start of the answer is shown.
                  </p>
                )}
              </section>
            </div>

            <div className="mt-[32px]">
              <Post0CopyButton
                text={`${
                  window.location.origin
                }/tools/does-chatgpt-recommend-you${queryFor(done.id, name)}`}
                label="Copy link to this result"
                className="border-post0-line bg-white hover:bg-post0-hover"
              />
              <p className="mt-[16px] text-[14px] leading-[1.6] text-post0-muted">
                This is one answer, collected through an API from the United
                States in English. It is not what every user sees: answers
                change from run to run and from person to person. We keep this
                result for a day.
              </p>
            </div>
          </div>
        </section>
      )}

      {done && <CallToAction weekly={weekly} />}
      {children}
      {!done && <CallToAction weekly={weekly} />}
    </>
  );
};
