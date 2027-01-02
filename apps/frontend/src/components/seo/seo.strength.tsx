'use client';

import 'reflect-metadata';
import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { range, round } from 'lodash';
import { useFetch } from '@post0/helpers/utils/custom.fetch';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import { Input } from '@post0/react/form/input';
import {
  pillOutlineClassName,
  RowButton,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import {
  SeoStrength,
  SeoStrengthDto,
  SeoStrengthSite,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { useSeoStrength } from '@post0/frontend/components/seo/use.seo';
import {
  invalidFields,
  Problem,
  serverMessage,
} from '@post0/frontend/components/seo/seo.form';
import { LoadFailed } from '@post0/frontend/components/seo/seo.lookups';

const plain = { escapeValue: false };

// told apart by colour and by dash, in the order the websites were added
const LINES: { colour: string; dash?: string }[] = [
  { colour: 'text-post0-ink' },
  { colour: 'text-post0-accent', dash: '6 4' },
  { colour: 'text-post0-rival', dash: '2 3' },
  { colour: 'text-post0-green-ink', dash: '9 3 2 3' },
  { colour: 'text-post0-amber-ink', dash: '12 4' },
];
// a dot on every reading while they can be told apart, then only on the latest
const DOTS = 31;

// a number not read for more than this many days is shown with its date
const FRESH_DAYS = 2;

const figure = (rating: number) => rating.toLocaleString('en-US');

// a reading belongs to a UTC day, whatever the clock of the one looking
const dayOf = (day: string, withYear?: boolean) =>
  new Date(day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    ...(withYear && { year: 'numeric' }),
    timeZone: 'UTC',
  });
const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000);
const sameYear = (a: string, b: string) => a.slice(0, 4) === b.slice(0, 4);
const signed = (by: number) => `${by > 0 ? '+' : ''}${figure(by)}`;

// up to five whole numbers just outside what was read, highest first, so that
// a small rise shows
const ticksOf = (ratings: number[]) => {
  const low = Math.max(0, Math.floor(Math.min(...ratings)) - 1);
  const high = Math.min(100, Math.ceil(Math.max(...ratings)) + 1);
  const step = Math.ceil((high - low) / 4);
  const count = Math.ceil((high - low) / step);
  const top = Math.min(100, low + step * count);
  return range(count + 1).map((i) => top - step * i);
};

// drawn once some website has two days of readings
const Graph: FC<{ sites: SeoStrengthSite[] }> = ({ sites }) => {
  const t = useT();
  const all = sites.flatMap((p) => p.points);
  const ticks = ticksOf(all.map((p) => p.rating));
  const top = ticks[0];
  const height = top - ticks[ticks.length - 1];
  const days = all.map((p) => p.day).sort();
  const first = days[0];
  const last = days[days.length - 1];
  const width = Date.parse(last) - Date.parse(first);
  // both in percent of the drawing
  const x = (day: string) =>
    ((Date.parse(day) - Date.parse(first)) / width) * 100;
  const y = (rating: number) => ((top - rating) / height) * 100;
  const years = !sameYear(first, last);

  // one line in words, for those who cannot see it: where it starts and ends
  const said = ({ domain, points }: SeoStrengthSite) => {
    const from = points[0];
    const to = points[points.length - 1];
    const values = {
      domain,
      first: figure(from.rating),
      firstDay: dayOf(from.day, years),
      last: figure(to.rating),
      lastDay: dayOf(to.day, years),
      change: signed(round(to.rating - from.rating, 1)),
      interpolation: plain,
    };
    return points.length > 1
      ? t(
          'seo_strength_graph_span',
          '{{domain}}: {{first}} on {{firstDay}}, {{last}} on {{lastDay}}, change {{change}}',
          values
        )
      : t(
          'seo_strength_graph_single',
          '{{domain}}: {{last}} on {{lastDay}}',
          values
        );
  };

  return (
    // time runs left to right in every language
    <div dir="ltr" className="flex flex-col gap-[4px]">
      <div className="flex gap-[8px] py-[6px] pe-[4px]">
        <div
          aria-hidden="true"
          className="relative h-[160px] w-[24px] shrink-0 text-[11px] text-post0-muted tabular-nums"
        >
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2"
              style={{ top: `${y(tick)}%` }}
            >
              {tick}
            </span>
          ))}
        </div>
        <svg
          role="img"
          aria-label={t(
            'seo_strength_graph',
            'Website strength over time. {{values}}',
            {
              values: sites
                .filter((p) => p.points.length)
                .map(said)
                .join('. '),
              interpolation: plain,
            }
          )}
          className="h-[160px] min-w-0 flex-1 overflow-visible"
        >
          {ticks.map((tick) => (
            <line
              key={tick}
              x1="0"
              x2="100%"
              y1={`${y(tick)}%`}
              y2={`${y(tick)}%`}
              stroke="currentColor"
              className="text-post0-hair"
            />
          ))}
          <svg
            aria-hidden="true"
            width="100%"
            height="100%"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="overflow-visible"
          >
            {sites.map(
              ({ domain, points }, index) =>
                !!points.length && (
                  <path
                    key={domain}
                    d={points
                      .map(
                        (p, i) => `${i ? 'L' : 'M'}${x(p.day)} ${y(p.rating)}`
                      )
                      .join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={LINES[index % LINES.length].dash}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    className={LINES[index % LINES.length].colour}
                  />
                )
            )}
          </svg>
          {sites.map(({ domain, points }, index) =>
            points.map(
              (p, i) =>
                (points.length <= DOTS || i === points.length - 1) && (
                  <circle
                    key={`${domain} ${p.day}`}
                    cx={`${x(p.day)}%`}
                    cy={`${y(p.rating)}%`}
                    r="3"
                    fill="currentColor"
                    className={LINES[index % LINES.length].colour}
                  />
                )
            )
          )}
        </svg>
      </div>
      <div
        aria-hidden="true"
        className="flex justify-between gap-[8px] ps-[32px] text-[11px] text-post0-muted tabular-nums"
      >
        <span>{dayOf(first, years)}</span>
        <span>{dayOf(last, years)}</span>
      </div>
    </div>
  );
};

// one website of the legend: its line, its number and how that moved
const Website: FC<{
  site: SeoStrengthSite;
  today: string;
  line: (typeof LINES)[number];
  busy: boolean;
  onRemove: () => void;
}> = ({
  site: { domain, rating, points, change },
  today,
  line,
  busy,
  onRemove,
}) => {
  const t = useT();
  const read = points[points.length - 1]?.day;
  const old = !!read && daysBetween(read, today) > FRESH_DAYS;

  const moved = () => {
    if (!points.length) {
      return t('seo_strength_none', 'no number yet');
    }
    if (!change) {
      const [{ day }] = points;
      if (day === today) {
        return t('seo_strength_today', 'first reading today');
      }
      // an old one is dated beside its number
      return old
        ? null
        : t('seo_strength_first', 'first reading on {{date}}', {
            date: dayOf(day),
            interpolation: plain,
          });
    }
    if (!change.by) {
      return t('seo_strength_same', 'no change');
    }
    return t('seo_strength_change', '{{change}} in {{count}} days', {
      change: signed(change.by),
      count: change.days,
    });
  };

  return (
    <li aria-label={domain} className="flex items-center gap-[10px] py-[10px]">
      <svg
        aria-hidden="true"
        width="24"
        height="8"
        className={clsx('shrink-0', line.colour)}
      >
        <line
          x1="0"
          x2="24"
          y1="4"
          y2="4"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray={line.dash}
        />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-[600] [overflow-wrap:anywhere]">
          {domain}
        </p>
        <p className="text-[13px] text-post0-muted">{moved()}</p>
      </div>
      {rating !== null && (
        <div className="flex flex-col items-end">
          <span className="text-[22px] font-[700] tabular-nums">
            {figure(rating)}
          </span>
          {old && (
            <span className="text-[12px] text-post0-muted">
              {t('seo_strength_last', 'last read {{date}}', {
                date: dayOf(read, !sameYear(read, today)),
                interpolation: plain,
              })}
            </span>
          )}
        </div>
      )}
      <RowButton
        aria-label={t('seo_strength_remove_name', 'Remove {{domain}}', {
          domain,
          interpolation: plain,
        })}
        disabled={busy}
        onClick={onRemove}
      >
        {t('seo_strength_remove', 'Remove')}
      </RowButton>
    </li>
  );
};

const Watched: FC<{
  data: Extract<SeoStrength, { enabled: true }>;
  onChanged: () => Promise<unknown>;
}> = ({ data: { sites, suggested, max, today }, onChanged }) => {
  const t = useT();
  const fetch = useFetch();
  const [domain, setDomain] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [announced, setAnnounced] = useState('');
  const [refocus, setRefocus] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const title = t('seo_strength_title', 'Website strength');
  const drawn = sites.some((p) => p.points.length > 1);

  // the button that had it is gone with its row. A full list has no field until
  // the shorter one is drawn
  useEffect(() => {
    if (refocus && field.current) {
      field.current.focus();
      setRefocus(false);
    }
  }, [refocus, sites]);

  // the answer when it went through, with what went wrong on screen when it did
  // not
  const send = async (
    method: 'POST' | 'DELETE',
    website: string,
    failed: string
  ) => {
    setProblem(null);
    setBusy(true);
    try {
      const response = await fetch('/seo/strength', {
        method,
        body: JSON.stringify({ domain: website }),
      });
      if (!response.ok) {
        // a full list is said in the server's words, meant for the customer
        setProblem(
          (response.status === 409 && (await serverMessage(response))) || failed
        );
      }
      return response.ok && response;
    } catch {
      setProblem(failed);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (website: string) => {
    if (invalidFields(SeoStrengthDto, { domain: website }).size) {
      setProblem(t('seo_website_problem', 'Write a website like example.com.'));
      return;
    }
    const added = await send(
      'POST',
      website,
      t('seo_strength_save_failed', 'We could not save that. Try again.')
    );
    if (added) {
      const { domain: watched } = await added.json();
      setDomain('');
      await onChanged();
      setAnnounced(
        t('seo_strength_added', '{{domain}} added', {
          domain: watched,
          interpolation: plain,
        })
      );
    }
  };

  const remove = async (website: string) => {
    const sure = await deleteDialog(
      t(
        'seo_strength_remove_confirm',
        'Stop watching {{domain}}? Its saved numbers are deleted.',
        { domain: website, interpolation: plain }
      ),
      t('seo_strength_remove', 'Remove'),
      t('seo_strength_remove_title', 'Remove this website?'),
      undefined,
      true
    );
    if (!sure) {
      return;
    }
    const removed = await send(
      'DELETE',
      website,
      t(
        'seo_strength_remove_failed',
        'We could not remove that website. Try again.'
      )
    );
    if (removed) {
      await onChanged();
      setAnnounced(
        t('seo_strength_removed', '{{domain}} removed', {
          domain: website,
          interpolation: plain,
        })
      );
      setRefocus(true);
    }
  };

  return (
    <section
      aria-label={title}
      className="min-w-0 flex flex-col gap-[14px] bg-white border border-post0-line rounded-[16px] p-[18px]"
    >
      <div className="flex flex-col gap-[2px]">
        <h2 className="text-[15px] font-[600]">{title}</h2>
        <p className="text-[13px] text-post0-muted">
          {t(
            'seo_strength_about',
            "How strong other sites' links make your website, from 0 to 100."
          )}
        </p>
      </div>
      {drawn && <Graph sites={sites} />}
      {sites.length ? (
        <ul className="flex flex-col divide-y divide-post0-hair">
          {sites.map((site, index) => (
            <Website
              key={site.domain}
              site={site}
              today={today}
              line={LINES[index % LINES.length]}
              busy={busy}
              onRemove={() => void remove(site.domain)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-[14px]">
          {t(
            'seo_strength_empty',
            'Add a website to start. We check it once a day.'
          )}
        </p>
      )}
      {!drawn && sites.some((p) => p.points[0]?.day === today) && (
        <p className="text-[13px] text-post0-muted">
          {t('seo_strength_tomorrow', 'The graph starts tomorrow.')}
        </p>
      )}
      {/* the licence asks for it next to the numbers, in these words */}
      <a
        href="https://ahrefs.com/"
        target="_blank"
        rel="noreferrer"
        className="self-start rounded-[4px] py-[4px] text-[12px] text-post0-muted underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        Domain Rating by Ahrefs
      </a>
      {!!suggested && (
        <RowButton
          className="self-start max-w-full truncate"
          disabled={busy}
          onClick={() => void add(suggested)}
        >
          {t('seo_strength_watch', 'Watch {{domain}}', {
            domain: suggested,
            interpolation: plain,
          })}
        </RowButton>
      )}
      {sites.length < max ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void add(domain);
          }}
          className="flex items-end gap-[8px]"
        >
          <div className="min-w-0 flex-1">
            <Input
              ref={field}
              disableForm
              removeError
              name="strength-website"
              label="Add a website"
              translationKey="seo_strength_add_label"
              aria-label={t('seo_strength_add_label', 'Add a website')}
              placeholder={t('seo_website_placeholder', 'yoursite.com')}
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="focus-within:ring-2 focus-within:ring-post0-ink"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className={`${pillOutlineClassName} inline-flex h-[42px] shrink-0 px-[18px] text-[14px]`}
          >
            {t('seo_strength_add', 'Add')}
          </button>
        </form>
      ) : (
        <p className="text-[13px] text-post0-muted">
          {t('seo_strength_full', 'You can watch up to {{max}} websites.', {
            max,
          })}
        </p>
      )}
      <Problem text={problem} />
      <p role="status" className="sr-only">
        {announced}
      </p>
    </section>
  );
};

// The Domain Rating of the websites the workspace watches, shown only where the
// server says there is such a thing
export const SeoStrengthCard: FC = () => {
  const t = useT();
  const { data, error, mutate } = useSeoStrength();

  if (!data) {
    if (!error) {
      return <Skeleton className="h-[240px] rounded-[16px]" />;
    }
    // a server without the route has no such feature either
    return error.message !== '404' ? (
      <LoadFailed
        text={t('seo_strength_load_failed', 'Could not load website strength.')}
        onRetry={() => mutate()}
      />
    ) : null;
  }

  return data.enabled ? (
    <Watched data={data} onChanged={() => mutate()} />
  ) : null;
};
