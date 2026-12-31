'use client';

import 'reflect-metadata';
import { FC, ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useVariables } from '@post0/react/helpers/variable.context';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  RowButton,
} from '@post0/frontend/components/design/primitives';
import { Fold, Folds } from '@post0/frontend/components/design/result';
import { useActionLabel } from '@post0/frontend/components/listening/use.listeners';
import {
  useQuestionActions,
  videoIdeaAddress,
} from '@post0/frontend/components/seo/seo.insights';
import {
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import {
  marketLabel,
  seoDate,
} from '@post0/frontend/components/seo/seo.lookups';
import { plain } from '@post0/frontend/components/seo/seo.weekly';
import {
  SEO_AUDIT_KINDS,
  SEO_RANK_DEPTH,
  SeoPlanDetail,
  SeoPlanItem,
  SeoPlanResult,
  SeoWebsiteLoaded,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export const figure = (value: number) => value.toLocaleString('en-US');

// shown before a fold takes the rest of a list
const SHOWN = 5;

const primaryClassName = `${pillPrimaryClassName} inline-flex min-h-[44px] px-[18px] text-[14px]`;
const outlineClassName = `${pillOutlineClassName} inline-flex min-h-[44px] px-[16px] text-[14px]`;
const cardClassName =
  'min-w-0 flex flex-col gap-[12px] bg-white border border-post0-line rounded-[12px] p-[18px]';
const rowsClassName = 'divide-y divide-post0-hair border-t border-post0-hair';

// what is advised, and the stored numbers that say why
const usePlanText = () => {
  const t = useT();
  const { createEnabled } = useVariables();

  return (item: SeoPlanItem): { title: string; why: string } => {
    switch (item.kind) {
      case 'compare': {
        const values = {
          brand: item.brand,
          rival: item.rival,
          rivalCount: item.rivalCount,
          ownCount: item.ownCount,
          answered: item.answered,
          interpolation: plain,
        };
        return {
          title: createEnabled
            ? t(
                'seo_plan_compare_title',
                'Make a video that compares {{brand}} and {{rival}}',
                values
              )
            : t(
                'seo_plan_compare_post_title',
                'Write a post that compares {{brand}} and {{rival}}',
                values
              ),
          why: t(
            'seo_plan_compare_why',
            'AI named {{rival}} in {{rivalCount}} of {{answered}} answers and {{brand}} in {{ownCount}}.',
            values
          ),
        };
      }
      case 'answer':
        return {
          title: t('seo_plan_answer_title', 'Answer "{{question}}"', {
            question: item.question,
            interpolation: plain,
          }),
          why: item.instead?.length
            ? t(
                'seo_plan_answer_why',
                'For this question, AI named {{brands}} and not {{brand}}.',
                {
                  brands: item.instead.join(', '),
                  brand: item.brand,
                  interpolation: plain,
                }
              )
            : t(
                'seo_plan_answer_why_nobody',
                'No answer to this question named {{brand}}.',
                { brand: item.brand, interpolation: plain }
              ),
        };
      case 'rank_fell': {
        const values = {
          country: marketLabel(item.market),
          domain: item.domain,
          previous: item.previous,
          date: seoDate(item.checkedAt),
          interpolation: plain,
        };
        return {
          title: t('seo_plan_rank_fell_title', 'Win back "{{keyword}}"', {
            keyword: item.keyword,
            interpolation: plain,
          }),
          why:
            item.position === null
              ? t(
                  'seo_plan_rank_gone_why',
                  'Google, {{country}}: {{domain}} was at position {{previous}} and was not in the top {{depth}} when checked {{date}}.',
                  { ...values, depth: SEO_RANK_DEPTH }
                )
              : t(
                  'seo_plan_rank_fell_why',
                  'Google, {{country}}: {{domain}} moved from position {{previous}} to {{position}}, as checked {{date}}.',
                  { ...values, position: item.position }
                ),
        };
      }
      case 'rank_low':
        return {
          title: t('seo_plan_rank_low_title', 'Push "{{keyword}}" up', {
            keyword: item.keyword,
            interpolation: plain,
          }),
          why: t(
            'seo_plan_rank_low_why',
            'Google, {{country}}: {{domain}} was at position {{position}} when checked {{date}}. Page 1 ends at position 10.',
            {
              country: marketLabel(item.market),
              domain: item.domain,
              position: item.position,
              date: seoDate(item.checkedAt),
              interpolation: plain,
            }
          ),
        };
      case 'page_two':
        return {
          title: t('seo_plan_page_two_title', 'Get "{{keyword}}" onto page 1', {
            keyword: item.keyword,
            interpolation: plain,
          }),
          why: [
            t(
              'seo_plan_page_two_why',
              'Google, {{country}}: {{number}} searches a month, and {{domain}} was at position {{position}} when listed {{date}}.',
              {
                count: item.volume,
                country: marketLabel(item.market),
                number: figure(item.volume),
                domain: item.domain,
                position: item.position,
                date: seoDate(item.listedAt),
                interpolation: plain,
              }
            ),
            item.mostSearched &&
              t(
                'seo_plan_page_two_most',
                'It is the most searched one close to page 1.'
              ),
          ]
            .filter(Boolean)
            .join(' '),
        };
      case 'easier':
        return {
          title: t(
            'seo_plan_easier_title',
            'Track easier searches than "{{keyword}}"',
            { keyword: item.keyword, interpolation: plain }
          ),
          why: t(
            'seo_plan_easier_why',
            'Google, {{country}}: "{{keyword}}" gets {{number}} searches a month and {{domain}} was not in the top {{depth}} when checked {{date}}. Smaller searches are usually easier to rank for.',
            {
              country: marketLabel(item.market),
              keyword: item.keyword,
              number: figure(item.volume),
              domain: item.domain,
              depth: SEO_RANK_DEPTH,
              date: seoDate(item.checkedAt),
              interpolation: plain,
            }
          ),
        };
      case 'fix_site': {
        const { title, fix } = SEO_AUDIT_KINDS[item.issue];
        const values = {
          count: item.pages,
          domain: item.domain,
          date: seoDate(item.checkedAt),
          fix: t(`seo_audit_fix_${item.issue}`, fix),
          interpolation: plain,
        };
        return {
          title: t(`seo_audit_issue_${item.issue}`, title),
          why: item.pages
            ? t(
                'seo_plan_fix_why',
                'Found on {{count}} pages of {{domain}} in your site check of {{date}}. {{fix}}',
                values
              )
            : t(
                'seo_plan_fix_whole_why',
                'Found in your site check of {{domain}} on {{date}}. {{fix}}',
                values
              ),
        };
      }
      case 'start_ai':
        return item.checkId
          ? {
              title: t('seo_plan_weekly_ai_title', 'Start the weekly AI check'),
              why: t(
                'seo_plan_weekly_ai_why',
                'Post0 asks AI assistants your questions every week and shows who they name.'
              ),
            }
          : {
              title: t(
                'seo_plan_check_ai_title',
                'Check what AI says about your brand'
              ),
              why: t(
                'seo_plan_check_ai_why',
                'Ask AI assistants the questions your buyers ask and see who they name.'
              ),
            };
      case 'update_website':
        return {
          title: t('seo_plan_update_title', 'Update your Google numbers'),
          why: t(
            'seo_plan_update_why',
            'Your numbers for {{domain}} are from {{date}}. Update them to see where you stand now.',
            {
              domain: item.domain,
              date: seoDate(item.measuredAt),
              interpolation: plain,
            }
          ),
        };
      case 'other_country':
        return {
          title: t('seo_plan_country_title', 'Try another country'),
          why: t(
            'seo_plan_country_why',
            'We only looked in {{country}}. If your buyers are somewhere else, check there.',
            { country: marketLabel(item.market), interpolation: plain }
          ),
        };
      case 'load_website':
        return {
          title: t(
            'seo_plan_load_title',
            'See the searches your website shows up for'
          ),
          why: t(
            'seo_plan_load_why',
            'Load your website numbers to find searches you are close to winning.'
          ),
        };
      case 'start_ranks':
        return {
          title: t('seo_plan_ranks_title', 'Track your Google rank'),
          why: t(
            'seo_overview_ranks_empty',
            'Track your keywords on Google to see their positions over time.'
          ),
        };
      case 'start_audit':
        return {
          title: t('seo_plan_audit_title', 'Check your website'),
          why: t(
            'seo_plan_audit_why',
            'Find problems that can keep your pages out of search results.'
          ),
        };
    }
  };
};

// opens the website numbers, on the choice of country where that is the step
export type ShowWebsite = (otherCountry?: boolean) => void;

// the one button that starts the work
const Start: FC<{
  item: SeoPlanItem;
  title: string;
  onShowWebsite: ShowWebsite;
}> = ({ item, title, onShowWebsite }) => {
  const t = useT();
  const { createEnabled } = useVariables();
  const { videoAddress, write } = useQuestionActions(
    'brand' in item ? item.brand : ''
  );
  const named = useActionLabel(title);
  const link = (text: string, href: string) => (
    <Link
      href={href}
      prefetch={false}
      aria-label={named(text)}
      className={primaryClassName}
    >
      {text}
    </Link>
  );
  const button = (text: string, onClick: () => void) => (
    <button
      type="button"
      aria-label={named(text)}
      onClick={onClick}
      className={primaryClassName}
    >
      {text}
    </button>
  );
  // a video where Post0 makes them, otherwise a post. `post` is what the post
  // starts with, not the idea, which is a note to the writer
  const make = (video: string, post: string) =>
    createEnabled
      ? link(t('seo_make_video', 'Make a video'), video)
      : button(t('seo_write_post', 'Write a post'), () => write(post));

  switch (item.kind) {
    case 'compare': {
      const values = {
        brand: item.brand,
        rival: item.rival,
        interpolation: plain,
      };
      return make(
        videoIdeaAddress(
          t(
            'seo_plan_compare_idea',
            'Compare {{brand}} and {{rival}} fairly: what each one does well, and who should pick which.',
            values
          )
        ),
        t('seo_plan_compare_post', '{{brand}} or {{rival}}?', values)
      );
    }
    case 'answer':
      return make(videoAddress(item.question), item.question);
    case 'rank_fell':
    case 'rank_low':
    case 'page_two':
      return make(
        videoIdeaAddress(
          t(
            'seo_plan_search_idea',
            'Answer what people search for on Google: "{{keyword}}". Show how {{domain}} helps.',
            {
              keyword: item.keyword,
              domain: item.domain,
              interpolation: plain,
            }
          )
        ),
        item.keyword
      );
    case 'easier':
      return link(
        t('seo_plan_easier', 'Find easier searches'),
        '/seo?tab=keywords'
      );
    case 'fix_site':
      return link(
        item.pages
          ? t('seo_plan_show_pages', 'Show the {{count}} pages', {
              count: item.pages,
            })
          : t('seo_overview_audit_open', 'Open Site check'),
        '/seo?tab=site'
      );
    case 'start_ai':
      return item.checkId
        ? // the page of a check is where the weekly one is started
          link(
            t('seo_plan_weekly_ai', 'Start the weekly check'),
            `/seo?result=${encodeURIComponent(item.checkId)}`
          )
        : link(t('seo_plan_check_ai', 'Check AI search'), '/seo?tab=ai');
    case 'update_website':
      return button(t('seo_plan_update', 'Update my numbers'), () =>
        onShowWebsite()
      );
    case 'other_country':
      return button(t('seo_plan_country', 'Choose a country'), () =>
        onShowWebsite(true)
      );
    case 'load_website':
      return button(t('seo_plan_load', 'Load my numbers'), () =>
        onShowWebsite()
      );
    case 'start_ranks':
      return link(
        t('seo_plan_set_up_ranks', 'Set up rank tracking'),
        '/seo?tab=ranks'
      );
    case 'start_audit':
      return link(t('seo_check_site', 'Check my site'), '/seo?tab=site');
  }
};

const headingClassName =
  'outline-none focus-visible:ring-2 focus-visible:ring-post0-ink';

// marking advice done and taking that back, which both change the plan
const useDone = (onChanged: () => unknown) => {
  const t = useT();
  const fetch = useFetch();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // what the last save did, a new one each time
  const [saved, setSaved] = useState<{ text: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // the button pressed leaves with its row, so focus goes to the heading
  useEffect(() => {
    if (saved) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [saved]);

  const send = async (path: string, options: RequestInit, text: string) => {
    const failed = t(
      'seo_weekly_email_failed',
      'We could not save that. Try again.'
    );
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      const response = await fetch(path, options);
      if (!response.ok) {
        setError((await serverMessage(response)) || failed);
      }
      // one that failed can be advice that is no longer there
      await onChanged();
      if (response.ok) {
        setSaved({ text });
      }
    } catch {
      setError(failed);
    } finally {
      setSaving(false);
    }
  };

  return {
    saving,
    error,
    heading,
    said: saved?.text,
    done: (key: string, name: string): void => {
      void send(
        '/seo/plan/done',
        { method: 'POST', body: JSON.stringify({ key }) },
        t('seo_plan_said_done', 'Marked done: {{name}}', {
          name,
          interpolation: plain,
        })
      );
    },
    undo: (id: string, name: string): void => {
      void send(
        `/seo/plan/done/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        t('seo_plan_said_undone', 'Undone: {{name}}', {
          name,
          interpolation: plain,
        })
      );
    },
  };
};

const Said: FC<{ text?: string }> = ({ text }) =>
  text ? (
    <p
      role="status"
      className="text-[13px] text-post0-muted [overflow-wrap:anywhere]"
    >
      {text}
    </p>
  ) : null;

const Actions: FC<{
  items: SeoPlanItem[];
  // the step of an answer, which says its area already and sits under a heading
  single?: boolean;
  saving: boolean;
  onDone: (key: string, name: string) => void;
  onShowWebsite: ShowWebsite;
}> = ({ items, single, saving, onDone, onShowWebsite }) => {
  const t = useT();
  const text = usePlanText();
  const sources = {
    ai: t('seo_tab_ai', 'AI search'),
    google: t('seo_plan_google', 'Google'),
    site: t('seo_website', 'Website'),
  };
  const done = t('seo_plan_done', 'Done');
  const Title = single ? 'h4' : 'h3';

  return (
    <ol className="divide-y divide-post0-hair">
      {items.map((item) => {
        const { title, why } = text(item);
        return (
          <li
            key={item.key}
            className={clsx(
              'flex flex-col items-start gap-[8px] [overflow-wrap:anywhere]',
              !single && 'py-[14px]'
            )}
          >
            {!single && (
              <span className="inline-flex items-center h-[22px] px-[8px] rounded-full bg-post0-fill text-[12px] font-[600] text-post0-muted">
                {sources[item.source]}
              </span>
            )}
            <Title className="text-[16px] leading-[1.35] font-[600]">
              {title}
            </Title>
            <p className="text-[14px] leading-[1.45] text-post0-muted">{why}</p>
            <div className="flex flex-wrap gap-[8px] pt-[2px]">
              <Start item={item} title={title} onShowWebsite={onShowWebsite} />
              <button
                type="button"
                aria-label={t('listening_action_for', '{{action}}: {{name}}', {
                  action: done,
                  name: title,
                  interpolation: plain,
                })}
                disabled={saving}
                onClick={() => onDone(item.key, title)}
                className={outlineClassName}
              >
                {done}
              </button>
            </div>
          </li>
        );
      })}
    </ol>
  );
};

// The one next step of an answer. What was marked done here can be taken back
// here
export const SeoPlanStep: FC<{
  item: SeoPlanItem | undefined;
  results: SeoPlanResult[];
  // where to go when there is no step
  more: ReactNode;
  onChanged: () => unknown;
  onShowWebsite: ShowWebsite;
}> = ({ item, results, more, onChanged, onShowWebsite }) => {
  const t = useT();
  const text = usePlanText();
  const { done, undo, saving, error, heading, said } = useDone(onChanged);
  const [marked, setMarked] = useState<string | null>(null);
  const taken = results.find((p) => p.item.key === marked);
  const undoText = t('seo_plan_undo', 'Undo');

  return (
    <div className="flex flex-col gap-[8px] border-t border-post0-hair pt-[12px]">
      <h3
        ref={heading}
        tabIndex={-1}
        className={`text-[13px] font-[600] text-post0-muted ${headingClassName}`}
      >
        {t('seo_three_step', 'Your next step')}
      </h3>
      <Said text={said} />
      {!!taken && (
        <RowButton
          className="self-start"
          aria-label={t('listening_action_for', '{{action}}: {{name}}', {
            action: undoText,
            name: text(taken.item).title,
            interpolation: plain,
          })}
          disabled={saving}
          onClick={() => {
            setMarked(null);
            undo(taken.id, text(taken.item).title);
          }}
        >
          {undoText}
        </RowButton>
      )}
      {item ? (
        <Actions
          items={[item]}
          single
          saving={saving}
          onDone={(key, name) => {
            setMarked(key);
            done(key, name);
          }}
          onShowWebsite={onShowWebsite}
        />
      ) : (
        <>
          <p className="text-[14px] text-post0-muted">
            {t('seo_three_no_step', 'Nothing to do here right now.')}
          </p>
          {more}
        </>
      )}
      <Problem text={error} />
    </div>
  );
};

// the advice that is not the step of an answer
export const SeoMoreIdeas: FC<{
  items: SeoPlanItem[];
  onChanged: () => unknown;
  onShowWebsite: ShowWebsite;
}> = ({ items, onChanged, onShowWebsite }) => {
  const t = useT();
  const { done, saving, error, heading, said } = useDone(onChanged);
  const title = t('seo_three_more', 'More ideas');

  if (!items.length && !said) {
    return null;
  }

  return (
    <section aria-label={title} className={cardClassName}>
      <h2
        ref={heading}
        tabIndex={-1}
        className={`text-[15px] font-[600] ${headingClassName}`}
      >
        {title}
      </h2>
      <Said text={said} />
      {!!items.length && (
        <Actions
          items={items}
          saving={saving}
          onDone={done}
          onShowWebsite={onShowWebsite}
        />
      )}
      <Problem text={error} />
    </section>
  );
};

// what was marked done, with its number then and the latest one
export const SeoPlanResults: FC<{
  results: SeoPlanResult[];
  onChanged: () => unknown;
}> = ({ results, onChanged }) => {
  const t = useT();
  const text = usePlanText();
  const { undo, saving, error, heading, said } = useDone(onChanged);
  const title = t('seo_plan_results', 'Did the work help?');
  const undoText = t('seo_plan_undo', 'Undo');
  const metrics = {
    ai_score: t('seo_overview_ai', 'AI search score'),
    position: t('seo_plan_position_metric', 'Google position'),
    pages: t('seo_plan_pages_metric', 'Pages with this problem'),
  };
  // why no newer number is coming
  const unmeasurable = {
    unlisted: t('seo_plan_unlisted', 'Not in the latest list of searches'),
    untracked: t('seo_plan_untracked', 'Not tracked now'),
    unchecked: t('seo_plan_not_rechecked', 'Not in your latest rank check'),
    changed: t('seo_plan_changed', 'Cannot compare: your AI check changed'),
  };

  // the section stays to say the last one was undone
  if (!results.length && !said) {
    return null;
  }

  const value = (metric: keyof typeof metrics, number: number | null) => {
    if (number === null) {
      return t('seo_plan_not_in_top', 'not in top {{depth}}', {
        depth: SEO_RANK_DEPTH,
      });
    }
    return metric === 'ai_score'
      ? t('seo_percent', '{{percent}}%', { percent: number })
      : figure(number);
  };
  const change = ({ metric, before, now, unmeasured }: SeoPlanResult) => {
    if (!metric) {
      return null;
    }
    if (unmeasured) {
      return unmeasurable[unmeasured];
    }
    if (!now) {
      return t('seo_plan_early', 'Too early');
    }
    return before
      ? t('seo_plan_change', 'Was {{before}}, now {{now}}', {
          before: value(metric, before.value),
          now: value(metric, now.value),
          interpolation: plain,
        })
      : t('seo_plan_now', 'Now {{now}}', {
          now: value(metric, now.value),
          interpolation: plain,
        });
  };

  return (
    <section aria-label={title} className={cardClassName}>
      <h2
        ref={heading}
        tabIndex={-1}
        className={`text-[15px] font-[600] ${headingClassName}`}
      >
        {title}
      </h2>
      <Said text={said} />
      {!!results.length && (
        <ul className={rowsClassName}>
          {results.map((result) => {
            const { title: advised } = text(result.item);
            const changed = change(result);
            return (
              <li
                key={result.id}
                className="flex flex-wrap items-center gap-x-[12px] gap-y-[8px] py-[10px]"
              >
                <div className="flex-1 min-w-[180px] flex flex-col gap-[2px] [overflow-wrap:anywhere]">
                  <p className="text-[14px]">{advised}</p>
                  <p className="text-[12px] text-post0-muted">
                    {[
                      result.metric === 'ai_score' && result.before
                        ? // the score then is over what was asked again since
                          t(
                            'seo_plan_same_questions',
                            'AI score on the same questions'
                          )
                        : result.metric && metrics[result.metric],
                      t('seo_plan_marked', 'Marked done {{date}}', {
                        date: seoDate(result.doneAt),
                        interpolation: plain,
                      }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                {!!changed && (
                  <p className="text-[14px] font-[600] tabular-nums">
                    {changed}
                  </p>
                )}
                <RowButton
                  aria-label={t(
                    'listening_action_for',
                    '{{action}}: {{name}}',
                    {
                      action: undoText,
                      name: advised,
                      interpolation: plain,
                    }
                  )}
                  disabled={saving}
                  onClick={() => undo(result.id, advised)}
                >
                  {undoText}
                </RowButton>
              </li>
            );
          })}
        </ul>
      )}
      <Problem text={error} />
    </section>
  );
};

// a list behind a number, its longer tail folded
const Rows: FC<{
  title: string;
  about?: string;
  rows: { key: string; main: ReactNode; note?: ReactNode; end?: string }[];
  more?: (count: number) => string;
}> = ({ title, about, rows, more }) => {
  const list = (shown: typeof rows) => (
    <ul className={rowsClassName}>
      {shown.map(({ key, main, note, end }) => (
        <li
          key={key}
          className="flex items-start justify-between gap-[12px] py-[8px] [overflow-wrap:anywhere]"
        >
          <div className="min-w-0 flex flex-col gap-[2px]">
            <p className="text-[14px] leading-[1.4]">{main}</p>
            {!!note && <p className="text-[12px] text-post0-muted">{note}</p>}
          </div>
          {!!end && (
            <p className="shrink-0 text-[13px] font-[600] tabular-nums">
              {end}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
  const rest = more ? rows.slice(SHOWN) : [];

  return (
    <div className="flex flex-col gap-[6px]">
      <div>
        <h3 className="text-[13px] font-[600]">{title}</h3>
        {!!about && <p className="text-[12px] text-post0-muted">{about}</p>}
      </div>
      {list(more ? rows.slice(0, SHOWN) : rows)}
      {!!rest.length && (
        <Folds>
          <Fold title={more!(rest.length)}>{list(rest)}</Fold>
        </Folds>
      )}
    </div>
  );
};

export const SeoQuestions: FC<{ ai: SeoPlanDetail['ai'] | undefined }> = ({
  ai,
}) => {
  const t = useT();

  if (!ai) {
    return null;
  }

  const said = ({
    named,
    answered,
    rivals,
  }: NonNullable<SeoPlanDetail['ai']>['questions'][number]) => {
    const values = { brands: rivals.join(', '), interpolation: plain };
    if (!named) {
      return rivals.length
        ? t('seo_named_instead', 'AI named {{brands}} instead', values)
        : t('seo_plan_not_named', 'Did not name you');
    }
    return [
      t('seo_plan_named', 'Named you in {{named}} of {{answered}} answers', {
        named,
        answered,
      }),
      rivals.length && t('seo_plan_also', 'Also named {{brands}}', values),
    ]
      .filter(Boolean)
      .join(' · ');
  };

  return (
    <Rows
      title={t('seo_plan_questions', 'Questions AI was asked')}
      about={t('seo_plan_asked', 'Asked {{date}}', {
        date: seoDate(ai.askedAt),
        interpolation: plain,
      })}
      rows={ai.questions.map((question) => ({
        key: question.question,
        main: question.question,
        note: said(question),
      }))}
      more={(count) =>
        t('seo_plan_more_questions', '{{count}} more questions', { count })
      }
    />
  );
};

export const SeoPositions: FC<{
  ranks: SeoPlanDetail['ranks'] | undefined;
}> = ({ ranks }) => {
  const t = useT();

  if (!ranks) {
    return null;
  }

  return (
    <Rows
      title={t('seo_plan_keywords', 'Your keywords')}
      about={t('seo_plan_checked', '{{domain}}, checked {{date}}', {
        domain: ranks.domain,
        date: seoDate(ranks.checkedAt),
        interpolation: plain,
      })}
      rows={ranks.keywords.map(({ keyword, status, position }) => ({
        key: keyword,
        main: keyword,
        end:
          status === 'ranked'
            ? `#${position}`
            : status === 'failed'
            ? t('seo_plan_unchecked', 'Could not check')
            : t('seo_plan_outside', 'Not in top {{depth}}', {
                depth: SEO_RANK_DEPTH,
              }),
      }))}
    />
  );
};

// searches the website shows up for behind page 1. `searches` is undefined
// while the plan is read, null before they were listed. `unread` is there after
// a load that could not read them, and takes the place of the invite to update
export const SeoClosest: FC<{
  searches: SeoPlanDetail['searches'] | undefined;
  unread: SeoWebsiteLoaded['unread'];
}> = ({ searches, unread }) => {
  const t = useT();
  const title = t('seo_plan_closest', 'Closest to page 1');
  const problem = (
    <Problem
      text={
        unread &&
        t(
          'seo_plan_closest_unread',
          'We could not read your searches this time. We charged {{charged}} credits, not {{price}}.',
          { charged: unread.credits, price: unread.price }
        )
      }
    />
  );

  if (searches === undefined) {
    return problem;
  }

  if (!searches?.rows.length) {
    return (
      <div className="flex flex-col gap-[2px]">
        <h3 className="text-[13px] font-[600]">{title}</h3>
        {unread ? (
          problem
        ) : (
          <p className="text-[12px] text-post0-muted">
            {searches
              ? t(
                  'seo_plan_closest_none',
                  'We found no searches between positions 11 and 100 with a known number of searches a month.'
                )
              : t(
                  'seo_plan_closest_missing',
                  'Update your numbers to see the searches nearest page 1.'
                )}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {problem}
      <Rows
        title={title}
        about={t('seo_plan_listed', 'Listed {{date}}', {
          date: seoDate(searches.listedAt),
          interpolation: plain,
        })}
        rows={searches.rows.map(({ keyword, position, volume }) => ({
          key: keyword,
          main: keyword,
          note: t('seo_plan_volume', '{{number}} searches a month', {
            count: volume,
            number: figure(volume),
            interpolation: plain,
          }),
          end: t('seo_plan_at', 'Position {{position}}', { position }),
        }))}
        more={(count) =>
          t('seo_plan_more_searches', '{{count}} more searches', { count })
        }
      />
    </>
  );
};

export const SeoProblems: FC<{
  audit: SeoPlanDetail['audit'] | undefined;
}> = ({ audit }) => {
  const t = useT();

  if (!audit?.issues.length) {
    return null;
  }

  return (
    <Rows
      title={t('seo_plan_problems', 'What to fix')}
      about={t('seo_plan_checked', '{{domain}}, checked {{date}}', {
        domain: audit.domain,
        date: seoDate(audit.checkedAt),
        interpolation: plain,
      })}
      rows={audit.issues.map(({ issue, pages }) => ({
        key: issue,
        main: t(`seo_audit_issue_${issue}`, SEO_AUDIT_KINDS[issue].title),
        end: pages
          ? t('seo_plan_pages', '{{count}} pages', { count: pages })
          : t('seo_plan_whole_site', 'Whole website'),
      }))}
      more={(count) =>
        t('seo_plan_more_problems', '{{count}} more problems', { count })
      }
    />
  );
};
