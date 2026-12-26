'use client';

import { FC, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { SlidersHorizontal } from 'lucide-react';
import { useCalendar } from '@post0/frontend/components/launches/calendar.context';
import { Switch } from '@post0/frontend/components/design/primitives';
import { BottomSheet } from '@post0/frontend/components/ui/bottom.sheet.component';
import { useT } from '@post0/react/translation/get.transation.service.client';

// What a post shows in the week and month calendars. Each view keeps its own
// choices in this browser.
export type CalendarViewOptions = {
  photo: boolean;
  media: boolean;
  caption: boolean;
  group: boolean;
};
type View = 'week' | 'month';
type Saved = Record<View, Partial<CalendarViewOptions>>;

const storageKey = 'post0.calendar.view-options';
const defaults: Record<View, Omit<CalendarViewOptions, 'photo'>> = {
  month: { media: true, caption: false, group: true },
  week: { media: true, caption: true, group: true },
};

const readSaved = (): Saved => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return { month: saved.month || {}, week: saved.week || {} };
  } catch {
    return { month: {}, week: {} };
  }
};

const useSavedOptions = create<{
  saved: Saved;
  change: (view: View, key: keyof CalendarViewOptions, on: boolean) => void;
}>((set) => ({
  saved: typeof window === 'undefined' ? { month: {}, week: {} } : readSaved(),
  change: (view, key, on) =>
    set((state) => {
      const saved = {
        ...state.saved,
        [view]: { ...state.saved[view], [key]: on },
      };
      try {
        localStorage.setItem(storageKey, JSON.stringify(saved));
      } catch {
        // the choice still applies until the page reloads
      }
      return { saved };
    }),
}));

export const useCalendarViewOptions = (): CalendarViewOptions => {
  const { display, integrations } = useCalendar();
  const view: View = display === 'week' ? 'week' : 'month';
  const saved = useSavedOptions((state) => state.saved[view]);
  // two accounts on one platform look the same without their photos
  const sharesPlatform = useMemo(() => {
    const seen = new Set<string>();
    return integrations.some(
      (integration) =>
        seen.has(integration.identifier) || !seen.add(integration.identifier)
    );
  }, [integrations]);
  return useMemo(
    () => ({
      ...defaults[view],
      ...saved,
      photo: saved.photo ?? sharesPlatform,
    }),
    [view, saved, sharesPlatform]
  );
};

const OptionRows: FC<{ view: View }> = ({ view }) => {
  const t = useT();
  const options = useCalendarViewOptions();
  const change = useSavedOptions((state) => state.change);
  const rows: { key: keyof CalendarViewOptions; label: string; hint: string }[] =
    [
      {
        key: 'photo',
        label: t('calendar_option_photo', 'Profile photo'),
        hint: t('calendar_option_photo_hint', 'Shows whose account posts'),
      },
      {
        key: 'media',
        label: t('calendar_option_media', 'Media'),
        hint: t('calendar_option_media_hint', 'A preview of the photo or video'),
      },
      {
        key: 'caption',
        label: t('calendar_option_caption', 'Caption'),
        hint:
          view === 'month'
            ? t(
                'calendar_option_caption_hint_month',
                'Posts without media always show it'
              )
            : t('calendar_option_caption_hint', 'The first lines of the post'),
      },
      {
        key: 'group',
        label: t('calendar_option_group', 'Group cross-posts'),
        hint: t(
          'calendar_option_group_hint',
          'One item for a post sent to several channels'
        ),
      },
    ];
  return (
    <div className="flex flex-col">
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex items-center justify-between gap-[12px] py-[10px] border-t border-post0-hair first:border-t-0"
        >
          <div className="min-w-0">
            <div className="text-[14px] text-post0-ink">{row.label}</div>
            <div className="text-[12px] text-post0-muted">{row.hint}</div>
          </div>
          <Switch
            on={options[row.key]}
            label={row.label}
            onChange={() => change(view, row.key, !options[row.key])}
          />
        </div>
      ))}
    </div>
  );
};

// The button beside Week / Month: a menu on desktop, a sheet on phones
export const CalendarViewOptionsMenu: FC = () => {
  const t = useT();
  const { display } = useCalendar();
  const view: View = display === 'week' ? 'week' : 'month';
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const title =
    view === 'week'
      ? t('week_view_options', 'Week view')
      : t('month_view_options', 'Month view');

  const isPhone = () => window.matchMedia('(max-width: 1025px)').matches;

  // the desktop menu closes on a click outside it; the phone sheet has its
  // own backdrop and close button
  useEffect(() => {
    if (!open || isPhone()) return;
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !buttonRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t('view_options', 'View options')}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
        className="h-[34px] mobile:h-[44px] mobile:w-[44px] px-[12px] mobile:px-0 rounded-full bg-white border border-post0-line flex items-center justify-center gap-[6px] text-[13px] font-[500] text-post0-ink hover:bg-post0-hover outline-none focus-visible:ring-2 focus-visible:ring-post0-ink"
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span className="mobile:hidden">{t('view_options', 'View options')}</span>
      </button>
      {open && !isPhone() && (
        <div
          ref={menuRef}
          role="dialog"
          aria-label={title}
          className="absolute end-0 top-[42px] z-[30] w-[280px] rounded-[16px] bg-white border border-post0-line px-[14px] pt-[10px] pb-[4px] shadow-[0_12px_32px_rgba(36,43,46,0.14)]"
        >
          <div className="text-[13px] font-[600] text-post0-ink pb-[4px]">
            {title}
          </div>
          <OptionRows view={view} />
        </div>
      )}
      {open && isPhone() && (
        <BottomSheet
          title={title}
          onClose={() => setOpen(false)}
          button={{ label: t('done', 'Done'), onClick: () => setOpen(false) }}
        >
          <OptionRows view={view} />
        </BottomSheet>
      )}
    </div>
  );
};
