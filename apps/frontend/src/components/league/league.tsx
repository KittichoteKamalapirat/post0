'use client';

import { FC, FormEvent, useState } from 'react';
import clsx from 'clsx';
import copy from 'copy-to-clipboard';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { deleteDialog } from '@post0/react/helpers/delete.dialog';
import {
  pillOutlineClassName,
  pillPrimaryClassName,
  Skeleton,
} from '@post0/frontend/components/design/primitives';
import { usePost0Referral } from '@post0/frontend/components/billing/use-post0-usage';
import { CUSTOMER_BRAND_NAME } from '@post0/helpers/configuration/brand.config';
import { drawLeagueCard } from '@post0/frontend/components/league/league.card';
import {
  useLeague,
  useLeagueActions,
} from '@post0/frontend/components/league/use.league';
import type {
  JoinedLeague,
  LeagueState,
} from '@post0/frontend/components/league/league.types';

const NAME_LENGTH = 24;
const cardClassName = 'rounded-[18px] bg-white border border-post0-line';

const useWords = () => {
  const t = useT();
  return {
    tiers: [
      t('league_bronze', 'Bronze'),
      t('league_silver', 'Silver'),
      t('league_gold', 'Gold'),
      t('league_diamond', 'Diamond'),
    ],
    days: [
      t('league_monday', 'Monday'),
      t('league_tuesday', 'Tuesday'),
      t('league_wednesday', 'Wednesday'),
      t('league_thursday', 'Thursday'),
      t('league_friday', 'Friday'),
      t('league_saturday', 'Saturday'),
      t('league_sunday', 'Sunday'),
    ],
  };
};

// How long the week still runs, in the largest unit that fits
const useTimeLeft = (endsAt: string) => {
  const t = useT();
  const hours = Math.max(
    0,
    Math.ceil((new Date(endsAt).getTime() - Date.now()) / 3_600_000)
  );
  return hours > 48
    ? t('league_days_left', '{{count}} days left', {
        count: Math.ceil(hours / 24),
      })
    : hours === 1
    ? t('league_hour_left', '1 hour left')
    : t('league_hours_left', '{{count}} hours left', { count: hours });
};

const NameForm: FC<{
  first: string;
  label: string;
  submit: string;
  onSubmit: (name: string) => Promise<void>;
}> = ({ first, label, submit, onSubmit }) => {
  const [name, setName] = useState(first);
  const [working, setWorking] = useState(false);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    setWorking(true);
    await onSubmit(name.trim());
    setWorking(false);
  };
  return (
    <form onSubmit={send} className="flex flex-wrap items-end gap-[10px]">
      <label className="min-w-0 flex-1 flex flex-col gap-[6px] text-start text-[13px] font-[600]">
        {label}
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={NAME_LENGTH}
          autoComplete="off"
          className="h-[44px] min-w-[180px] px-[12px] rounded-[10px] border border-post0-line bg-white text-[15px] font-[400] text-post0-ink"
        />
      </label>
      <button
        type="submit"
        disabled={working || name.trim().length < 2}
        className={`${pillPrimaryClassName} inline-flex h-[44px] px-[20px] text-[14px] disabled:opacity-50`}
      >
        {submit}
      </button>
    </form>
  );
};

const Rules: FC<{ moveUp?: JoinedLeague['moveUp'] }> = ({ moveUp }) => {
  const t = useT();
  return (
    <p className="text-[13px] leading-[1.5] text-post0-muted">
      {t(
        'league_rules',
        'How it works: every day you publish a post through Post0 counts once, however many posts go out that day. You play each week in a group of up to 30. When the week ends, the first {{places}} who posted on at least {{days}} days move up a league, and who did not post at all moves down. Days and weeks run on UTC time, Monday to Sunday, the same for everybody.',
        { places: moveUp?.places ?? 5, days: moveUp?.days ?? 3 }
      )}
    </p>
  );
};

const Join: FC<{ onJoin: (name: string) => Promise<void> }> = ({ onJoin }) => {
  const t = useT();
  return (
    <div className="w-full max-w-[640px] mx-auto flex flex-col gap-[20px] pt-[28px] mobile:pt-[8px]">
      <div className="text-center">
        <h1 className="mb-[8px] text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
          {t('league_title', 'Post every day. Climb the League.')}
        </h1>
        <p className="text-[15px] text-post0-muted">
          {t(
            'league_subtitle',
            'A weekly game with other people who post with Post0. Keep your streak, beat your group, move up.'
          )}
        </p>
      </div>
      <div className={`${cardClassName} flex flex-col gap-[14px] p-[20px]`}>
        <NameForm
          first=""
          label={t('league_name', 'Your name in the League')}
          submit={t('league_join', 'Join the League')}
          onSubmit={onJoin}
        />
        <p className="text-[13px] leading-[1.45] text-post0-muted">
          {t(
            'league_name_note',
            'The others in your group see this name and the days you posted. They see nothing else of your account.'
          )}
        </p>
      </div>
      <Rules />
    </div>
  );
};

const Invite: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data } = usePost0Referral();
  if (!data?.code) {
    return null;
  }
  const link = `${window.location.origin}/auth?ref=${data.code}`;
  return (
    <div className={`${cardClassName} flex flex-col gap-[10px] p-[18px]`}>
      <h2 className="text-[16px] font-[600]">
        {t('league_invite_title', 'Play against your friends')}
      </h2>
      <p className="text-[13px] leading-[1.45] text-post0-muted">
        {t(
          'league_invite_body',
          'A friend who signs up with your link and joins the League starts in the Bronze League. While you are there too, they are put in your group when it has a free place.'
        )}
      </p>
      <div className="flex flex-wrap items-center gap-[10px]">
        <input
          readOnly
          value={link}
          aria-label={t('post0_invite_link', 'Your invite link')}
          onFocus={(event) => event.currentTarget.select()}
          className="min-w-0 flex-1 h-[44px] px-[12px] rounded-[10px] border border-post0-line bg-post0-fill text-[13px] text-post0-ink"
        />
        <button
          type="button"
          className={`${pillOutlineClassName} inline-flex h-[44px] px-[16px] text-[13px]`}
          onClick={() => {
            copy(link);
            toaster.show(
              t('link_copied_to_clipboard', 'Link copied to clipboard')
            );
          }}
        >
          {t('copy_link', 'Copy Link')}
        </button>
      </div>
    </div>
  );
};

// The member posts this picture themselves, wherever they like
const LeagueCard: FC<{ league: JoinedLeague; tier: string }> = ({
  league,
  tier,
}) => {
  const t = useT();
  const toaster = useToaster();
  const [working, setWorking] = useState(false);

  const share = async () => {
    setWorking(true);
    const blob = await drawLeagueCard(league, {
      title: t('league_card_title', '{{brand}} League', {
        brand: CUSTOMER_BRAND_NAME,
      }),
      tier,
      rank: t('league_card_rank', 'Place {{rank}} of {{count}} this week', {
        rank: league.rank,
        count: league.rows.length,
      }),
      streak: t('league_card_streak', 'days posting in a row'),
      week: t('league_card_week', 'My week, Monday to Sunday'),
    }).catch((): null => null);
    setWorking(false);
    if (!blob) {
      toaster.show(
        t('league_card_failed', 'Could not make the picture. Try again.'),
        'warning'
      );
      return;
    }
    const file = new File([blob], 'post0-league.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      // closing the share sheet is not a failure
      await navigator.share({ files: [file] }).catch(() => undefined);
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <button
      type="button"
      disabled={working}
      onClick={() => void share()}
      className={`${pillOutlineClassName} inline-flex h-[44px] px-[18px] text-[14px] disabled:opacity-50`}
    >
      {t('league_card_save', 'Share my card')}
    </button>
  );
};

const Board: FC<{ league: JoinedLeague }> = ({ league }) => {
  const t = useT();
  const { days } = useWords();
  return (
    <ol className={`${cardClassName} overflow-hidden`}>
      {league.rows.map((row, index) => (
        <li
          key={index}
          aria-current={row.you ? 'true' : undefined}
          className={clsx(
            'flex items-center gap-[12px] px-[16px] py-[12px] border-b border-post0-hair last:border-b-0',
            row.you && 'bg-post0-fill'
          )}
        >
          <span className="w-[24px] shrink-0 text-[14px] font-[600] tabular-nums text-post0-muted">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 text-[15px] font-[600] [overflow-wrap:anywhere]">
            {row.name}
            {row.you && (
              <span className="ms-[8px] text-[12px] font-[500] text-post0-muted">
                {t('league_you', 'You')}
              </span>
            )}
          </span>
          <span
            role="img"
            aria-label={
              row.score
                ? t('league_row_days', 'Posted on {{days}}', {
                    days: days.filter((_, day) => row.days[day]).join(', '),
                  })
                : t('league_row_none', 'No post this week')
            }
            className="flex shrink-0 gap-[4px] mobile:gap-[3px]"
          >
            {row.days.map((posted, day) => (
              <span
                key={day}
                className={clsx(
                  'w-[14px] h-[14px] rounded-full border mobile:w-[11px] mobile:h-[11px]',
                  posted
                    ? 'bg-post0-ink border-post0-ink'
                    : day === league.week.today
                    ? 'border-post0-ink'
                    : 'border-post0-hair-strong'
                )}
              />
            ))}
          </span>
          <span className="w-[20px] shrink-0 text-end text-[15px] font-[700] tabular-nums">
            {row.score}
          </span>
        </li>
      ))}
    </ol>
  );
};

const Joined: FC<{
  league: JoinedLeague;
  onChange: (league: LeagueState) => void;
}> = ({ league, onChange }) => {
  const t = useT();
  const toaster = useToaster();
  const { tiers } = useWords();
  const { rename, leave } = useLeagueActions();
  const [renaming, setRenaming] = useState(false);
  const timeLeft = useTimeLeft(league.week.endsAt);
  const tier = t('league_tier', '{{tier}} League', {
    tier: tiers[league.tier] ?? tiers[0],
  });
  const failed = (error: string | null) =>
    toaster.show(
      error || t('league_failed', 'That did not work. Try again.'),
      'warning'
    );

  const stats = [
    {
      value: league.streak.current,
      label: t('league_streak', 'days in a row'),
    },
    { value: league.streak.best, label: t('league_best', 'longest streak') },
    {
      value: `${league.rank}/${league.rows.length}`,
      label: t('league_rank', 'place this week'),
    },
  ];
  const next =
    league.move === 'up'
      ? t(
          'league_move_up',
          'If the week ended now, you would move up to the {{tier}} League.',
          { tier: tiers[league.tier + 1] }
        )
      : league.move === 'down'
      ? t(
          'league_move_down',
          'Without a post this week you move down to the {{tier}} League.',
          { tier: tiers[league.tier - 1] }
        )
      : league.tier === league.tiers - 1
      ? t('league_move_top', 'You are in the highest league. Post to stay.')
      : t(
          'league_move_stay',
          'To move up, be in the first {{places}} and post on at least {{days}} days.',
          league.moveUp
        );

  return (
    <div className="w-full max-w-[760px] mx-auto flex flex-col gap-[16px] pt-[28px] mobile:pt-[8px]">
      <div className="flex flex-wrap items-end justify-between gap-[8px]">
        <div className="min-w-0">
          <h1 className="text-[32px] leading-[1.15] font-[700] tracking-[-0.03em] mobile:text-[26px]">
            {tier}
          </h1>
          <p className="mt-[4px] text-[14px] text-post0-muted [overflow-wrap:anywhere]">
            {league.name} · {timeLeft}
          </p>
        </div>
        <LeagueCard league={league} tier={tier} />
      </div>

      <p
        role="status"
        className={`${cardClassName} p-[16px] text-[15px] font-[600]`}
      >
        {league.streak.postedToday
          ? t('league_today_done', 'You posted today. Your streak is safe.')
          : league.streak.current
          ? t(
              'league_today_open',
              'Publish a post today to keep your {{count}} day streak.',
              { count: league.streak.current }
            )
          : t('league_today_start', 'Publish a post today to start a streak.')}
      </p>

      <dl className="grid grid-cols-3 gap-[10px]">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`${cardClassName} flex flex-col-reverse p-[16px]`}
          >
            <dt className="mt-[2px] text-[13px] text-post0-muted">
              {stat.label}
            </dt>
            <dd className="text-[28px] leading-[1.1] font-[700] tabular-nums">
              {stat.value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-[8px]">
        <h2 className="text-[16px] font-[600]">
          {t('league_board', 'Your group this week')}
        </h2>
        <Board league={league} />
        <p className="text-[14px] text-post0-ink">{next}</p>
      </div>

      <Invite />
      <Rules moveUp={league.moveUp} />

      {renaming ? (
        <div className={`${cardClassName} p-[16px]`}>
          <NameForm
            first={league.name}
            label={t('league_name', 'Your name in the League')}
            submit={t('save', 'Save')}
            onSubmit={async (name) => {
              const { data, error } = await rename(name);
              if (!data) {
                return failed(error);
              }
              setRenaming(false);
              onChange(data);
            }}
          />
        </div>
      ) : (
        <div className="flex flex-wrap gap-[8px]">
          <button
            type="button"
            onClick={() => setRenaming(true)}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[16px] text-[13px]`}
          >
            {t('league_rename', 'Change my name')}
          </button>
          <button
            type="button"
            onClick={async () => {
              if (
                !(await deleteDialog(
                  t(
                    'league_leave_sure',
                    'You leave your group and lose your league. Your posts stay as they are.'
                  ),
                  t('league_leave', 'Leave the League'),
                  undefined,
                  undefined,
                  true
                ))
              ) {
                return;
              }
              const { data, error } = await leave();
              if (!data) {
                return failed(error);
              }
              onChange(data);
            }}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[16px] text-[13px]`}
          >
            {t('league_leave', 'Leave the League')}
          </button>
        </div>
      )}
    </div>
  );
};

export const League: FC = () => {
  const t = useT();
  const toaster = useToaster();
  const { data, error, mutate } = useLeague();
  const { join } = useLeagueActions();
  const show = (league: LeagueState) => {
    void mutate(league, { revalidate: false });
  };

  if (!data) {
    return error ? (
      <div
        role="alert"
        className="flex-1 flex items-center justify-center gap-[12px] text-[14px] text-post0-muted"
      >
        {t('league_load_failed', 'Could not load the League.')}
        <button
          type="button"
          onClick={() => void mutate()}
          className={`${pillOutlineClassName} inline-flex h-[34px] px-[14px] text-[13px]`}
        >
          {t('try_again', 'Try again')}
        </button>
      </div>
    ) : (
      <div className="w-full max-w-[760px] mx-auto pt-[28px]" aria-busy="true">
        <Skeleton className="h-[220px] rounded-[18px]" />
      </div>
    );
  }

  if (!data.joined) {
    return (
      <Join
        onJoin={async (name) => {
          const joined = await join(name);
          if (!joined.data) {
            toaster.show(
              joined.error ||
                t('league_failed', 'That did not work. Try again.'),
              'warning'
            );
            return;
          }
          show(joined.data);
        }}
      />
    );
  }

  return <Joined league={data} onChange={show} />;
};
