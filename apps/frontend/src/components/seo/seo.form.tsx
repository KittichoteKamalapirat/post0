'use client';

import 'reflect-metadata';
import { Dispatch, FC, SetStateAction, useState } from 'react';
import { plainToInstance } from 'class-transformer';
import { validateSync, ValidationError } from 'class-validator';
import { Sparkles } from 'lucide-react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { Checkbox } from '@post0/react/form/checkbox';
import {
  CloseGlyph,
  pillOutlineClassName,
  pillPrimaryClassName,
  RoundButton,
  RowButton,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import {
  Fold,
  Folds,
  ResultCard,
  ResultHeadline,
} from '@post0/frontend/components/design/result';
import { Working } from '@post0/frontend/components/design/working';
import { CreditsLeft } from '@post0/frontend/components/seo/seo.credits';
import {
  SEO_ENGINES,
  SEO_MAX_RANK_KEYWORDS,
  SeoEngine,
  SeoSetup,
  SeoWebsiteDto,
  StartSeoCheckDto,
  SuggestSeoQuestionsDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useMounted } from '@post0/frontend/components/seo/use.seo';
import { SeoOverview } from '@post0/frontend/components/seo/seo.types';

// the same limits as StartSeoCheckDto
const MAX_RIVALS = 5;
const MAX_QUESTIONS = 10;

// where "Fill in from my website" is
type Fill =
  | { step: 'idle' }
  | { step: 'reading'; asked: string }
  | { step: 'read'; note: string }
  | { step: 'failed'; error: string };

type Rival = { name: string; domain: string };

// the fields a website can fill
type Written = {
  brand: string;
  description: string;
  competitors: Rival[];
  questions: string[];
};

export type SeoDraft = Written & {
  domain: string;
  engines: SeoEngine[];
  // kept with the form, so that a look at another tab loses none of it
  fill: Fill;
  suggestOpen: boolean;
  // everything under the website, folded until the customer wants to change it
  editOpen: boolean;
  // what the last fill put in the form, '' and [] where it put nothing
  filled: Written;
};

export const emptyDraft: SeoDraft = {
  brand: '',
  domain: '',
  description: '',
  competitors: [],
  questions: [''],
  engines: Object.keys(SEO_ENGINES) as SeoEngine[],
  fill: { step: 'idle' },
  suggestOpen: false,
  editOpen: false,
  filled: { brand: '', description: '', competitors: [], questions: [] },
};

const toRequest = ({
  brand,
  domain,
  competitors,
  questions,
  engines,
}: SeoDraft) => ({
  brand,
  domain,
  competitors: competitors.filter((p) => p.name.trim() || p.domain.trim()),
  questions: questions.map((p) => p.trim()).filter(Boolean),
  engines,
});

// The rows the customer wrote stay where they are. The others, empty or still as
// a fill left them, give their place to what is new
const refill = <T,>(
  rows: T[],
  written: (row: T) => boolean,
  fresh: T[],
  max: number
) => {
  const added = fresh.slice(0, max - rows.filter(written).length);
  const left = [...added];
  return {
    rows: [
      ...rows.flatMap((row) => (written(row) ? [row] : left.splice(0, 1))),
      ...left,
    ],
    added,
  };
};

const sameAs = (text: string) => text.trim().toLowerCase();

const withNewQuestions = (
  rows: string[],
  written: (question: string) => boolean,
  suggested: string[]
) => {
  const asked = new Set(rows.filter(written).map(sameAs));
  return refill(
    rows,
    written,
    suggested.filter((p) => !asked.has(sameAs(p))),
    MAX_QUESTIONS
  );
};

// What a website says goes where the customer has written nothing. A field still
// holding what the last fill put there counts as empty, so that a second website
// replaces the first and whatever the customer changed stays
const fillFrom = (draft: SeoDraft, setup: SeoSetup): SeoDraft => {
  const before = draft.filled;
  const free = (value: string, put: string) => !value.trim() || value === put;
  const freeBrand = free(draft.brand, before.brand);
  const freeDescription = free(draft.description, before.description);
  const questions = withNewQuestions(
    draft.questions,
    (p) => !!p.trim() && !before.questions.includes(p),
    setup.questions
  );

  const theirs = ({ name, domain }: Rival) =>
    !!(name.trim() || domain.trim()) &&
    !before.competitors.some((p) => p.name === name && p.domain === domain);
  const own = draft.competitors.filter(theirs);
  // a customer who listed their own rivals gets none added
  const rivals =
    own.length && !before.competitors.length
      ? { rows: draft.competitors, added: [] }
      : refill(
          draft.competitors,
          theirs,
          setup.competitors
            .map(({ name, domain }) => ({ name, domain: domain || '' }))
            .filter((p) => !own.some((o) => sameAs(o.name) === sameAs(p.name))),
          MAX_RIVALS
        );

  return {
    ...draft,
    brand: freeBrand ? setup.brand : draft.brand,
    description: freeDescription ? setup.description : draft.description,
    questions: questions.rows.length ? questions.rows : [''],
    competitors: rivals.rows,
    filled: {
      brand: freeBrand ? setup.brand : '',
      description: freeDescription ? setup.description : '',
      questions: questions.added,
      competitors: rivals.added,
    },
  };
};

export const invalidFields = (dto: new () => object, body: object) =>
  new Set(
    validateSync(plainToInstance<object, object>(dto, body)).map(
      (error) => error.property
    )
  );

export const serverMessage = async (response: Response) => {
  const body = await response.json().catch(() => null);
  return typeof body?.message === 'string' ? body.message : null;
};

export const Problem: FC<{ text?: string | false | null }> = ({ text }) =>
  text ? (
    <p role="alert" className="text-[13px] text-post0-accent">
      {text}
    </p>
  ) : null;

// the keywords of a rank check, and of weekly rank tracking
export const KeywordFields: FC<{
  keywords: string[];
  onChange: (keywords: string[]) => void;
  // what the server's rules say is wrong with them, once a send was tried
  wrong?: ValidationError;
  // those of weekly tracking, named apart from the ones of the check form
  tracked?: boolean;
}> = ({ keywords, onChange, wrong, tracked }) => {
  const t = useT();

  return (
    <>
      <p className="text-[13px] text-post0-muted">
        {t(
          'seo_rank_keywords_hint',
          'Add up to 10 searches you want to be found for.'
        )}
      </p>
      {keywords.map((keyword, index) => (
        <div key={index} className="flex items-center gap-[8px]">
          <div className="flex-1 min-w-0">
            <Input
              disableForm
              removeError
              name={`keyword-${index}`}
              label=""
              aria-label={
                tracked
                  ? t(
                      'seo_rank_tracked_keyword_number',
                      'Tracked keyword {{number}}',
                      { number: index + 1 }
                    )
                  : t('seo_rank_keyword_number', 'Keyword {{number}}', {
                      number: index + 1,
                    })
              }
              placeholder={t(
                'seo_rank_keyword_placeholder',
                'best meal planner app'
              )}
              maxLength={80}
              value={keyword}
              onChange={(e) =>
                onChange(
                  keywords.map((p, i) => (i === index ? e.target.value : p))
                )
              }
            />
          </div>
          {keywords.length > 1 && (
            <RoundButton
              label={
                tracked
                  ? t(
                      'seo_remove_tracked_keyword',
                      'Remove tracked keyword {{number}}',
                      { number: index + 1 }
                    )
                  : t('seo_remove_keyword', 'Remove keyword {{number}}', {
                      number: index + 1,
                    })
              }
              onClick={() => onChange(keywords.filter((_, i) => i !== index))}
            >
              <CloseGlyph />
            </RoundButton>
          )}
        </div>
      ))}
      <Problem
        text={
          !!wrong &&
          (!keywords.some((p) => p.trim())
            ? t('seo_rank_empty', 'Write at least one keyword.')
            : wrong.constraints?.matches
            ? t(
                'seo_rank_operator',
                'Leave out search operators such as site: or intitle:.'
              )
            : wrong.constraints?.printable
            ? t(
                'seo_rank_hidden',
                'Leave out tabs and other hidden characters.'
              )
            : t(
                'seo_rank_problem',
                'Each keyword needs 2 to 80 characters, and no two can be the same.'
              ))
        }
      />
      {keywords.length < SEO_MAX_RANK_KEYWORDS && (
        <div>
          <RowButton onClick={() => onChange([...keywords, ''])}>
            {t('seo_add_keyword', 'Add a keyword')}
          </RowButton>
        </div>
      )}
    </>
  );
};

export const SeoForm: FC<{
  overview: SeoOverview;
  draft: SeoDraft;
  setDraft: Dispatch<SetStateAction<SeoDraft>>;
  onStarted: (id: string) => void;
  onRefresh: () => void;
}> = ({ overview, draft, setDraft, onStarted, onRefresh }) => {
  const t = useT();
  const fetch = useFetch();
  const mounted = useMounted();
  const [tried, setTried] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const { fill, suggestOpen, editOpen } = draft;

  const change = (patch: Partial<SeoDraft>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const request = toRequest(draft);
  const invalid = tried ? invalidFields(StartSeoCheckDto, request) : new Set();
  const answers = request.questions.length * request.engines.length;
  const cost = answers * overview.cost.answer;
  const { left, monthly } = overview.credits;

  const short = !left
    ? monthly
      ? t('seo_no_credits_month', 'You have no credits left this month.')
      : t('seo_no_credits', 'You have used all your credits.')
    : cost > left
    ? t(
        'seo_short_credits',
        'This check needs {{cost}} credits and you have {{left}}. Remove some questions or assistants.',
        { cost, left }
      )
    : null;

  const setRival = (
    index: number,
    patch: Partial<SeoDraft['competitors'][number]>
  ) =>
    change({
      competitors: draft.competitors.map((p, i) =>
        i === index ? { ...p, ...patch } : p
      ),
    });

  // the check may have started all the same, and is charged if it did
  const unknown = () =>
    t(
      'seo_error_lookup_unknown',
      'Something went wrong. Look at your past results before you try again.'
    );

  const failedStart = async (response: Response) => {
    switch (response.status) {
      case 409:
        return t(
          'seo_error_credits',
          'You do not have enough credits for this check. Use fewer questions or assistants.'
        );
      case 429:
        // the server says which limit it was, in words meant for the customer
        return (
          (await serverMessage(response)) ??
          t('seo_error_busy', 'Please wait a little and try again.')
        );
      case 503:
        return t(
          'seo_error_unavailable',
          'AI search checks are not available right now. Please try again later.'
        );
      case 400:
        return t('seo_error_form', 'Check the form and try again.');
      default:
        return unknown();
    }
  };

  const start = async () => {
    setTried(true);
    setStartError(null);
    const wrong = invalidFields(StartSeoCheckDto, request);
    if (wrong.size) {
      // what is wrong must be in sight. The website is always
      if (wrong.size > 1 || !wrong.has('domain')) {
        change({ editOpen: true });
      }
      return;
    }
    setStarting(true);
    try {
      const response = await fetch('/seo/checks', {
        method: 'POST',
        body: JSON.stringify(request),
      });
      if (response.ok) {
        const { id } = await response.json();
        setTried(false);
        // what it said about the fill is done with
        setDraft((d) =>
          d.fill.step === 'reading' ? d : { ...d, fill: { step: 'idle' } }
        );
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

  const suggest = async () => {
    const body = {
      brand: draft.brand,
      domain: draft.domain,
      description: draft.description,
    };
    const wrong = invalidFields(SuggestSeoQuestionsDto, body);
    if (wrong.has('brand') || wrong.has('domain')) {
      setSuggestError(
        t('seo_suggest_needs_brand', 'Write your brand and website first.')
      );
      return;
    }
    if (wrong.has('description')) {
      setSuggestError(
        t(
          'seo_suggest_needs_description',
          'Describe your product in at least 10 characters.'
        )
      );
      return;
    }
    setSuggestError(null);
    setSuggesting(true);
    const failed = t(
      'seo_suggest_failed',
      'We could not write questions right now. Try again, or write your own.'
    );
    try {
      const response = await fetch('/seo/questions', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setSuggestError(
          (response.status === 429 && (await serverMessage(response))) || failed
        );
        return;
      }
      const { questions } = await response.json();
      // into the form as it is now, which a fill may have changed since
      setDraft((d) => ({
        ...d,
        questions: withNewQuestions(d.questions, (p) => !!p.trim(), questions)
          .rows,
        suggestOpen: false,
      }));
    } catch {
      setSuggestError(failed);
    } finally {
      setSuggesting(false);
    }
  };

  // a reading under way is about the website that was there, so it is dropped
  const changeWebsite = (domain: string) => {
    const note = t(
      'seo_fill_moved',
      'Nothing was filled in, because you changed the website while we read it.'
    );
    setDraft((d) => ({
      ...d,
      domain,
      fill:
        d.fill.step === 'reading' && d.fill.asked !== domain
          ? { step: 'read', note }
          : d.fill,
    }));
  };

  const fillFailed = () =>
    t(
      'seo_fill_failed',
      'We could not fill in the form. Try again, or fill it in yourself.'
    );

  const failedFill = async (response: Response) => {
    switch (response.status) {
      case 422:
        return t(
          'seo_fill_unreadable',
          'We could not read that website. You can still fill in the form yourself.'
        );
      case 429:
        return (
          (await serverMessage(response)) ??
          t('seo_error_busy', 'Please wait a little and try again.')
        );
      case 503:
        return t(
          'seo_fill_unavailable',
          'We cannot fill in from a website right now. You can still fill in the form yourself.'
        );
      default:
        return fillFailed();
    }
  };

  const fillIn = async () => {
    if (fill.step === 'reading') {
      return;
    }
    const asked = draft.domain;
    if (invalidFields(SeoWebsiteDto, { domain: asked }).size) {
      change({
        fill: {
          step: 'failed',
          error: t('seo_website_problem', 'Write a website like example.com.'),
        },
      });
      return;
    }
    const run: Fill = { step: 'reading', asked };
    change({ fill: run });
    // the form as it is when the answer lands, which may have been typed in
    // since, and may be drawn anew after a look at another tab
    const land = (next: (d: SeoDraft) => SeoDraft) =>
      setDraft((d) => (d.fill === run ? next(d) : d));
    const fail = (error: string) =>
      land((d) => ({ ...d, fill: { step: 'failed', error } }));
    try {
      const response = await fetch('/seo/setup', {
        method: 'POST',
        body: JSON.stringify({ domain: asked }),
      });
      if (!response.ok) {
        fail(await failedFill(response));
        return;
      }
      const setup: SeoSetup = await response.json();
      const said = !!(
        setup.brand ||
        setup.description ||
        setup.questions.length ||
        setup.competitors.length
      );
      const nothing = t(
        'seo_fill_nothing',
        'We found nothing there to fill in. You can still fill in the form yourself.'
      );
      const typed = t(
        'seo_fill_typed',
        'Nothing was filled in, you have typed it all already. Clear a field to fill it again.'
      );
      const done = t(
        'seo_fill_done',
        'Filled in. We never change what you typed. Check everything before you start.'
      );
      land((d) => {
        const next = fillFrom(d, setup);
        const put = Object.values(next.filled).some((p) => p.length);
        return {
          ...next,
          // where the description is, so it can be read and changed
          suggestOpen: d.suggestOpen || !!setup.description,
          fill: { step: 'read', note: put ? done : said ? typed : nothing },
        };
      });
    } catch {
      fail(fillFailed());
    }
  };

  const rivals = request.competitors.length;
  const begun =
    editOpen ||
    !!draft.brand.trim() ||
    request.questions.length > 0 ||
    !!rivals;

  // not a <form>: Enter in a field must not start a check that costs credits
  return (
    <div className="flex flex-col gap-[24px] pt-[12px]">
      <div className="flex flex-col gap-[10px] text-center">
        <ResultHeadline>
          {t('seo_form_title', 'Does AI recommend you?')}
        </ResultHeadline>
        <p className="mx-auto max-w-[480px] text-[16px] leading-[1.5] text-post0-muted">
          {t(
            'seo_form_subtitle',
            'We ask ChatGPT, Gemini and Google what your buyers ask, and look for your name.'
          )}
        </p>
      </div>

      <div className="flex flex-col items-center gap-[12px]">
        <div className="w-full max-w-[560px] flex items-center gap-[8px] rounded-full border border-post0-line bg-white p-[6px] focus-within:border-post0-ink">
          <input
            name="domain"
            aria-label={t('seo_website', 'Website')}
            placeholder={t('seo_website_placeholder', 'yoursite.com')}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={draft.domain}
            onChange={(e) => changeWebsite(e.target.value)}
            onKeyDown={(e) => {
              // reading a website is free
              if (e.key === 'Enter') {
                void fillIn();
              }
            }}
            className="h-[48px] min-w-0 flex-1 bg-transparent ps-[18px] text-[17px] text-post0-ink outline-none placeholder:text-post0-placeholder"
          />
          <button
            type="button"
            disabled={fill.step === 'reading'}
            onClick={fillIn}
            className={`${
              begun ? pillOutlineClassName : pillPrimaryClassName
            } inline-flex shrink-0 h-[48px] px-[22px] text-[15px]`}
          >
            {t('seo_fill_in', 'Fill in')}
          </button>
        </div>
        <Problem
          text={
            invalid.has('domain') &&
            fill.step !== 'failed' &&
            t('seo_website_problem', 'Write a website like example.com.')
          }
        />
        <Problem text={fill.step === 'failed' && fill.error} />
        {fill.step === 'reading' ? (
          <Working
            steps={[
              t('seo_step_open', 'Opening your website'),
              t('seo_step_read', 'Reading what you sell'),
              t('seo_step_write', 'Writing questions your buyers ask'),
            ]}
          />
        ) : fill.step === 'read' ? (
          <p role="status" className="text-center text-[14px] text-post0-muted">
            {fill.note}
          </p>
        ) : null}
        {!begun && fill.step !== 'reading' && (
          <button
            type="button"
            onClick={() => change({ editOpen: true })}
            className="min-h-[44px] text-[15px] font-[600] underline underline-offset-2"
          >
            {t('seo_fill_myself', 'Fill it in myself')}
          </button>
        )}
      </div>

      {begun && (
        <ResultCard
          title={
            draft.brand.trim()
              ? t('seo_ready', 'Ready to check {{brand}}', {
                  brand: draft.brand.trim(),
                  // React escapes it already
                  interpolation: { escapeValue: false },
                })
              : t('seo_your_check', 'Your check')
          }
        >
          <div className="mt-[12px]">
            <Folds>
              <Fold
                title={[
                  t('seo_sum_rivals', '{{count}} rivals', { count: rivals }),
                  t('seo_sum_questions', '{{count}} questions', {
                    count: request.questions.length,
                  }),
                  t('seo_sum_assistants', '{{count}} AI assistants', {
                    count: request.engines.length,
                  }),
                ].join(', ')}
                aside={t('edit', 'Edit')}
                open={editOpen}
                onToggle={(open) =>
                  setDraft((d) =>
                    d.editOpen === open ? d : { ...d, editOpen: open }
                  )
                }
              >
                <div className="flex flex-col gap-[20px] pt-[8px]">
                  <SettingsSection title={t('seo_your_brand', 'Your brand')}>
                    <div className="flex flex-col gap-[6px] px-[18px] py-[14px]">
                      <Input
                        disableForm
                        removeError
                        name="brand"
                        label="Brand name"
                        translationKey="seo_brand"
                        aria-label={t('seo_brand', 'Brand name')}
                        maxLength={80}
                        value={draft.brand}
                        onChange={(e) => change({ brand: e.target.value })}
                      />
                      <Problem
                        text={
                          invalid.has('brand') &&
                          t('seo_brand_problem', 'Write your brand name.')
                        }
                      />
                    </div>
                  </SettingsSection>

                  <SettingsSection title={t('seo_rivals', 'Rivals (optional)')}>
                    <div className="flex flex-col gap-[10px] px-[18px] py-[14px]">
                      <p className="text-[13px] text-post0-muted">
                        {t(
                          'seo_rivals_hint',
                          'Add up to 5 rivals to see how often the assistants name them.'
                        )}
                      </p>
                      {draft.competitors.map((rival, index) => (
                        <div
                          key={index}
                          className="flex items-center gap-[8px]"
                        >
                          <div className="flex-1 min-w-0 grid grid-cols-2 gap-[8px] mobile:grid-cols-1">
                            <Input
                              disableForm
                              removeError
                              name={`rival-${index}`}
                              label=""
                              aria-label={t(
                                'seo_rival_name',
                                'Rival {{number}} name',
                                {
                                  number: index + 1,
                                }
                              )}
                              placeholder={t(
                                'seo_rival_name_placeholder',
                                'Name'
                              )}
                              maxLength={80}
                              value={rival.name}
                              onChange={(e) =>
                                setRival(index, { name: e.target.value })
                              }
                            />
                            <Input
                              disableForm
                              removeError
                              name={`rival-website-${index}`}
                              label=""
                              aria-label={t(
                                'seo_rival_website',
                                'Rival {{number}} website',
                                {
                                  number: index + 1,
                                }
                              )}
                              placeholder={t(
                                'seo_rival_website_placeholder',
                                'Website (optional)'
                              )}
                              inputMode="url"
                              autoCapitalize="none"
                              value={rival.domain}
                              onChange={(e) =>
                                setRival(index, { domain: e.target.value })
                              }
                            />
                          </div>
                          <RoundButton
                            label={t(
                              'seo_remove_rival',
                              'Remove rival {{number}}',
                              {
                                number: index + 1,
                              }
                            )}
                            onClick={() =>
                              change({
                                competitors: draft.competitors.filter(
                                  (_, i) => i !== index
                                ),
                              })
                            }
                          >
                            <CloseGlyph />
                          </RoundButton>
                        </div>
                      ))}
                      <Problem
                        text={
                          invalid.has('competitors') &&
                          t(
                            'seo_rivals_problem',
                            'Each rival needs a name. A website must look like example.com.'
                          )
                        }
                      />
                      {draft.competitors.length < MAX_RIVALS && (
                        <div>
                          <RowButton
                            onClick={() =>
                              change({
                                competitors: [
                                  ...draft.competitors,
                                  { name: '', domain: '' },
                                ],
                              })
                            }
                          >
                            {t('seo_add_rival', 'Add a rival')}
                          </RowButton>
                        </div>
                      )}
                    </div>
                  </SettingsSection>

                  <SettingsSection
                    title={t('seo_questions', 'Questions buyers ask')}
                  >
                    <div className="flex flex-col gap-[10px] px-[18px] py-[14px]">
                      <p className="text-[13px] text-post0-muted">
                        {t(
                          'seo_questions_hint',
                          'Write up to 10 questions a buyer would ask an assistant. Leave your brand name out.'
                        )}
                      </p>
                      {draft.questions.map((question, index) => (
                        <div
                          key={index}
                          className="flex items-center gap-[8px]"
                        >
                          <div className="flex-1 min-w-0">
                            <Input
                              disableForm
                              removeError
                              name={`question-${index}`}
                              label=""
                              aria-label={t(
                                'seo_question_number',
                                'Question {{number}}',
                                {
                                  number: index + 1,
                                }
                              )}
                              placeholder={t(
                                'seo_question_placeholder',
                                'What is the best tool for…?'
                              )}
                              maxLength={300}
                              value={question}
                              onChange={(e) =>
                                change({
                                  questions: draft.questions.map((p, i) =>
                                    i === index ? e.target.value : p
                                  ),
                                })
                              }
                            />
                          </div>
                          {draft.questions.length > 1 && (
                            <RoundButton
                              label={t(
                                'seo_remove_question',
                                'Remove question {{number}}',
                                {
                                  number: index + 1,
                                }
                              )}
                              onClick={() =>
                                change({
                                  questions: draft.questions.filter(
                                    (_, i) => i !== index
                                  ),
                                })
                              }
                            >
                              <CloseGlyph />
                            </RoundButton>
                          )}
                        </div>
                      ))}
                      <Problem
                        text={
                          invalid.has('questions') &&
                          (request.questions.length
                            ? t(
                                'seo_questions_problem',
                                'Each question needs at least 5 characters, and no two can be the same.'
                              )
                            : t(
                                'seo_questions_empty',
                                'Write at least one question.'
                              ))
                        }
                      />
                      <div className="flex flex-wrap gap-[8px]">
                        {draft.questions.length < MAX_QUESTIONS && (
                          <RowButton
                            onClick={() =>
                              change({ questions: [...draft.questions, ''] })
                            }
                          >
                            {t('seo_add_question', 'Add a question')}
                          </RowButton>
                        )}
                        <RowButton
                          aria-expanded={suggestOpen}
                          onClick={() => change({ suggestOpen: !suggestOpen })}
                          className="inline-flex items-center gap-[6px]"
                        >
                          <Sparkles size={14} aria-hidden />
                          {t('seo_suggest', 'Suggest questions')}
                        </RowButton>
                      </div>
                      {suggestOpen && (
                        <div className="flex flex-col gap-[10px] rounded-[10px] bg-post0-canvas p-[14px]">
                          <Input
                            disableForm
                            removeError
                            name="description"
                            label="What does your product do? One line is enough."
                            translationKey="seo_description"
                            aria-label={t(
                              'seo_description',
                              'What does your product do? One line is enough.'
                            )}
                            maxLength={600}
                            value={draft.description}
                            onChange={(e) =>
                              change({ description: e.target.value })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !suggesting) {
                                void suggest();
                              }
                            }}
                          />
                          <Problem text={suggestError} />
                          <div>
                            <Button
                              secondary
                              loading={suggesting}
                              onClick={suggest}
                            >
                              {t('seo_write_questions', 'Write 5 questions')}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </SettingsSection>

                  <SettingsSection
                    title={t('seo_assistants', 'Assistants to ask')}
                  >
                    <div className="flex flex-col gap-[10px] px-[18px] py-[16px]">
                      <div className="flex flex-wrap gap-x-[24px] gap-y-[14px]">
                        {overview.engines.map((engine) => (
                          <Checkbox
                            key={engine.id}
                            disableForm
                            name={engine.id}
                            label={engine.label}
                            checked={draft.engines.includes(engine.id)}
                            // Checkbox keeps the handler it was first given until it is
                            // toggled, so this must not read `draft`
                            onChange={({ target }) =>
                              setDraft((d) => ({
                                ...d,
                                engines: overview.engines
                                  .map((p) => p.id)
                                  .filter((id) =>
                                    id === engine.id
                                      ? target.value
                                      : d.engines.includes(id)
                                  ),
                              }))
                            }
                          />
                        ))}
                      </div>
                      <Problem
                        text={
                          invalid.has('engines') &&
                          t(
                            'seo_engines_problem',
                            'Choose at least one assistant.'
                          )
                        }
                      />
                    </div>
                  </SettingsSection>
                </div>
              </Fold>
            </Folds>
          </div>
          <button
            type="button"
            disabled={!!short || starting}
            onClick={start}
            className={`${pillPrimaryClassName} mt-[18px] flex w-full min-h-[56px] px-[20px] text-[17px]`}
          >
            {starting ? t('loading', 'Loading') : t('seo_start', 'Start check')}
          </button>
          <div className="mt-[12px] flex flex-col items-center gap-[4px] text-center">
            <p className="text-[14px] text-post0-muted" aria-live="polite">
              {cost
                ? t('seo_uses', 'Uses {{credits}}', {
                    credits: t('seo_cost_credits', '{{count}} credits', {
                      count: cost,
                    }),
                  })
                : t(
                    'seo_cost_none',
                    'Add a question and an assistant to see the cost.'
                  )}
            </p>
            <Problem text={short || startError} />
          </div>
        </ResultCard>
      )}
      <div className="flex justify-center">
        <CreditsLeft credits={overview.credits} className="justify-center" />
      </div>
    </div>
  );
};
