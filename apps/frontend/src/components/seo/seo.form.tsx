'use client';

import 'reflect-metadata';
import { Dispatch, FC, SetStateAction, useState } from 'react';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { uniqBy } from 'lodash';
import { Sparkles } from 'lucide-react';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { Button } from '@post0/react/form/button';
import { Input } from '@post0/react/form/input';
import { Checkbox } from '@post0/react/form/checkbox';
import {
  CloseGlyph,
  RoundButton,
  RowButton,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import {
  SEO_ENGINES,
  SeoEngine,
  StartSeoCheckDto,
  SuggestSeoQuestionsDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SeoOverview } from '@post0/frontend/components/seo/seo.types';

// the same limits as StartSeoCheckDto
const MAX_RIVALS = 5;
const MAX_QUESTIONS = 10;

export type SeoDraft = {
  brand: string;
  domain: string;
  description: string;
  competitors: { name: string; domain: string }[];
  questions: string[];
  engines: SeoEngine[];
};

export const emptyDraft: SeoDraft = {
  brand: '',
  domain: '',
  description: '',
  competitors: [],
  questions: [''],
  engines: Object.keys(SEO_ENGINES) as SeoEngine[],
};

// rows left empty are not sent, and not counted in the cost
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

// the fields the server would refuse, checked with its own rules
const invalidFields = (
  dto: typeof StartSeoCheckDto | typeof SuggestSeoQuestionsDto,
  body: object
) =>
  new Set(
    validateSync(plainToInstance<object, object>(dto, body)).map(
      (error) => error.property
    )
  );

const serverMessage = async (response: Response) => {
  const body = await response.json().catch(() => null);
  return typeof body?.message === 'string' ? body.message : null;
};

const Problem: FC<{ text?: string | false | null }> = ({ text }) =>
  text ? (
    <p role="alert" className="text-[13px] text-post0-accent">
      {text}
    </p>
  ) : null;

export const SeoForm: FC<{
  overview: SeoOverview;
  draft: SeoDraft;
  setDraft: Dispatch<SetStateAction<SeoDraft>>;
  onStarted: (id: string) => void;
  // credits or the list of checks may have changed
  onRefused: () => void;
}> = ({ overview, draft, setDraft, onStarted, onRefused }) => {
  const t = useT();
  const fetch = useFetch();
  const [tried, setTried] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);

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
        return t(
          'seo_error_unknown',
          'Something went wrong. Please try again.'
        );
    }
  };

  const start = async () => {
    setTried(true);
    setStartError(null);
    if (invalidFields(StartSeoCheckDto, request).size) {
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
        onStarted(id);
      } else {
        setStartError(await failedStart(response));
        onRefused();
      }
    } catch {
      setStartError(
        t('seo_error_offline', 'Could not reach Post0. Check your connection.')
      );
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
      change({
        // what the customer typed stays, the suggestions come after it
        questions: uniqBy(
          [...request.questions, ...(questions as string[])],
          (p) => p.toLowerCase()
        ).slice(0, MAX_QUESTIONS),
      });
      setSuggestOpen(false);
    } catch {
      setSuggestError(failed);
    } finally {
      setSuggesting(false);
    }
  };

  // not a <form>: Enter in a field must not start a check that costs credits
  return (
    <div className="flex flex-col gap-[16px]">
      <SettingsSection title={t('seo_your_brand', 'Your brand')}>
        <div className="grid grid-cols-2 gap-[12px] px-[18px] py-[14px] mobile:grid-cols-1">
          <div className="flex flex-col gap-[6px]">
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
          <div className="flex flex-col gap-[6px]">
            <Input
              disableForm
              removeError
              name="domain"
              label="Website"
              translationKey="seo_website"
              aria-label={t('seo_website', 'Website')}
              placeholder="example.com"
              inputMode="url"
              autoCapitalize="none"
              value={draft.domain}
              onChange={(e) => change({ domain: e.target.value })}
            />
            <Problem
              text={
                invalid.has('domain') &&
                t('seo_website_problem', 'Write a website like example.com.')
              }
            />
          </div>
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
            <div key={index} className="flex items-center gap-[8px]">
              <div className="flex-1 min-w-0 grid grid-cols-2 gap-[8px] mobile:grid-cols-1">
                <Input
                  disableForm
                  removeError
                  name={`rival-${index}`}
                  label=""
                  aria-label={t('seo_rival_name', 'Rival {{number}} name', {
                    number: index + 1,
                  })}
                  placeholder={t('seo_rival_name_placeholder', 'Name')}
                  maxLength={80}
                  value={rival.name}
                  onChange={(e) => setRival(index, { name: e.target.value })}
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
                  onChange={(e) => setRival(index, { domain: e.target.value })}
                />
              </div>
              <RoundButton
                label={t('seo_remove_rival', 'Remove rival {{number}}', {
                  number: index + 1,
                })}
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

      <SettingsSection title={t('seo_questions', 'Questions buyers ask')}>
        <div className="flex flex-col gap-[10px] px-[18px] py-[14px]">
          <p className="text-[13px] text-post0-muted">
            {t(
              'seo_questions_hint',
              'Write up to 10 questions a buyer would ask an assistant. Leave your brand name out.'
            )}
          </p>
          {draft.questions.map((question, index) => (
            <div key={index} className="flex items-center gap-[8px]">
              <div className="flex-1 min-w-0">
                <Input
                  disableForm
                  removeError
                  name={`question-${index}`}
                  label=""
                  aria-label={t('seo_question_number', 'Question {{number}}', {
                    number: index + 1,
                  })}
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
                      questions: draft.questions.filter((_, i) => i !== index),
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
                : t('seo_questions_empty', 'Write at least one question.'))
            }
          />
          <div className="flex flex-wrap gap-[8px]">
            {draft.questions.length < MAX_QUESTIONS && (
              <RowButton
                onClick={() => change({ questions: [...draft.questions, ''] })}
              >
                {t('seo_add_question', 'Add a question')}
              </RowButton>
            )}
            <RowButton
              aria-expanded={suggestOpen}
              onClick={() => setSuggestOpen(!suggestOpen)}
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
                onChange={(e) => change({ description: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !suggesting) {
                    void suggest();
                  }
                }}
              />
              <Problem text={suggestError} />
              <div>
                <Button secondary loading={suggesting} onClick={suggest}>
                  {t('seo_write_questions', 'Write 5 questions')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </SettingsSection>

      <SettingsSection title={t('seo_assistants', 'Assistants to ask')}>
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
                        id === engine.id ? target.value : d.engines.includes(id)
                      ),
                  }))
                }
              />
            ))}
          </div>
          <Problem
            text={
              invalid.has('engines') &&
              t('seo_engines_problem', 'Choose at least one assistant.')
            }
          />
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
              ? `${t('seo_cost_answers', '{{count}} answers', {
                  count: answers,
                })}, ${t('seo_cost_credits', '{{count}} credits', {
                  count: cost,
                })}`
              : t(
                  'seo_cost_none',
                  'Add a question and an assistant to see the cost.'
                )}
          </div>
          <Problem text={short || startError} />
        </div>
        <Button
          className="font-[600] shrink-0"
          loading={starting}
          disabled={!!short}
          onClick={start}
        >
          {t('seo_start', 'Start check')}
        </Button>
      </div>
    </div>
  );
};
