import { FC } from 'react';
import clsx from 'clsx';
import dayjs from 'dayjs';

// a sample week of poster cards for the sign-in page: platform, and the
// gradient a cover frame would show. null leaves the day open.
const week: Array<Array<{ platform: string; tone: string }> | null> = [
  [
    { platform: 'tiktok', tone: 'from-[#d9b48a] to-[#7a4a2a]' },
    { platform: 'instagram-standalone', tone: 'from-[#f0d2a8] to-[#b06a3a]' },
  ],
  [{ platform: 'youtube', tone: 'from-[#f3dcb4] to-[#c58a4e]' }],
  null,
  [
    { platform: 'tiktok', tone: 'from-[#cf9a6c] to-[#6d3a1e]' },
    { platform: 'instagram-standalone', tone: 'from-[#cbb9a3] to-[#5e4a38]' },
  ],
  [{ platform: 'youtube', tone: 'from-[#f1d8ae] to-[#a8713f]' }],
  [{ platform: 'tiktok', tone: 'from-[#a89480] to-[#3e2f22]' }],
  null,
];

export const WeekGlimpse: FC<{ title: string; className?: string }> = ({
  title,
  className,
}) => {
  const monday = dayjs().startOf('week').add(1, 'day');
  return (
    <div
      className={clsx(
        'bg-white border border-post0-line rounded-[24px] p-[20px] shadow-[0_18px_40px_rgba(36,43,46,0.08)]',
        className
      )}
    >
      <div className="flex items-baseline justify-between mb-[14px]">
        <b className="text-[16px] font-[600]">{title}</b>
        <span className="text-[12px] text-post0-muted">
          {monday.format('MMM D')} – {monday.add(6, 'day').format('D')}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-[8px]">
        {week.map((posts, day) => {
          const date = monday.add(day, 'day');
          return (
            <div key={day} className="flex flex-col gap-[6px] min-w-0">
              <span
                className={clsx(
                  'text-[11px] font-[600] uppercase',
                  date.isSame(dayjs(), 'day')
                    ? 'text-post0-accent'
                    : 'text-post0-muted'
                )}
              >
                {date.format('ddd')}
              </span>
              {posts ? (
                posts.map((post, i) => (
                  <div
                    key={i}
                    className={clsx(
                      'relative aspect-[3/4] rounded-[10px] bg-gradient-to-b',
                      post.tone
                    )}
                  >
                    <img
                      src={`/icons/platforms/${post.platform}.png`}
                      className="absolute top-[6px] start-[6px] w-[14px] h-[14px] rounded-[4px] shadow-[0_0_0_1.5px_white]"
                      alt=""
                    />
                  </div>
                ))
              ) : (
                <div className="aspect-[3/4] rounded-[10px] border border-dashed border-post0-hair-strong" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
