import { FC } from 'react';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';
import clsx from 'clsx';
import dayjs from 'dayjs';

// a sample week of posts for the sign-in page: platform and cover frame.
// null leaves the day open.
const week: Array<Array<{ platform: string; cover: string }> | null> = [
  [
    { platform: 'tiktok', cover: 'kimchi-soup' },
    { platform: 'instagram-standalone', cover: 'kimchi-soup' },
  ],
  [{ platform: 'youtube', cover: 'tom-yum-shrimp' }],
  null,
  [
    { platform: 'tiktok', cover: 'curry-pot' },
    { platform: 'instagram-standalone', cover: 'curry-pot' },
  ],
  [{ platform: 'youtube', cover: 'christmas-soup' }],
  [{ platform: 'tiktok', cover: 'sakura-soup' }],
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
                    className="relative aspect-[3/4] rounded-[10px] overflow-hidden bg-post0-fill"
                  >
                    <img
                      src={`/post0/week/${post.cover}.jpg`}
                      className="absolute inset-0 w-full h-full object-cover"
                      alt=""
                    />
                    <PlatformIcon
                      identifier={post.platform}
                      size={20}
                      className="absolute top-[6px] start-[6px]"
                      tileClassName="shadow-[0_0_0_1.5px_white]"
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
