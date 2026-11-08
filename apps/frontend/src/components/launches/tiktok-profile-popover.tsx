'use client';

import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import ImageWithFallback from '@gitroom/react/helpers/image.with.fallback';
import copy from 'copy-to-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useSWR from 'swr';
import styles from './tiktok-profile-popover.module.scss';

type TikTokProfile = {
  name: string;
  avatarUrl?: string;
  username?: string;
  bio?: string;
  profileUrl?: string;
  verified?: boolean;
};

const useTikTokProfile = (id: string, open: boolean) => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    const response = await fetch(`/integrations/tiktok/${id}/profile`);
    if (!response.ok) {
      throw new Error('Could not load the TikTok profile');
    }
    return (await response.json()) as TikTokProfile;
  }, [fetch, id]);

  return useSWR(open ? `tiktok-profile:${id}` : null, load, {
    revalidateOnFocus: false,
  });
};

export function TikTokProfilePopover({
  id,
  name,
  picture,
  username,
}: {
  id: string;
  name: string;
  picture: string;
  username?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const { data, error, isLoading, mutate } = useTikTokProfile(id, open);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !buttonRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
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
    const closeOnScroll = (event: Event) => {
      if (!popoverRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', closeOnScroll, true);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', closeOnScroll, true);
    };
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const bounds = buttonRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.min(
      Math.max(12, bounds.right + 8),
      window.innerWidth - width - 12
    );
    const top = Math.min(
      Math.max(12, bounds.top - 10),
      window.innerHeight - 330
    );
    setPosition({ top: Math.max(12, top), left });
    setCopied(false);
    setOpen(true);
  };

  const profileUrl = data?.profileUrl;
  let safeProfileUrl: string | undefined;
  try {
    const url = new URL(profileUrl || '');
    if (
      url.protocol === 'https:' &&
      (url.hostname === 'tiktok.com' || url.hostname.endsWith('.tiktok.com'))
    ) {
      safeProfileUrl = url.href;
    }
  } catch {}

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`View ${name} TikTok profile`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggle}
        className="group-[.sidebar]:hidden flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full border border-tableBorder text-textColor/60 hover:bg-boxHover hover:text-textColor focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span aria-hidden="true" className="text-[13px] font-semibold">
          i
        </span>
      </button>
      {open &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="TikTok account details"
            className={`${styles.popover} fixed z-[1000] max-h-[calc(100vh-24px)] w-[320px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-[18px] border border-tableBorder bg-newBgColorInner p-[20px] text-textColor shadow-menu`}
            style={position}
          >
            <div className="flex items-start justify-between">
              <span
                className="flex h-[26px] w-[26px] items-center justify-center rounded-[7px] bg-primary text-white"
                aria-hidden="true"
              >
                ♪
              </span>
              <button
                type="button"
                aria-label="Close account details"
                onClick={() => setOpen(false)}
                className="flex h-[26px] w-[26px] items-center justify-center rounded-full text-textColor/60 hover:bg-boxHover"
              >
                ×
              </button>
            </div>
            {isLoading ? (
              <p className="mt-[20px] text-[14px] text-textColor/60">
                Loading TikTok profile…
              </p>
            ) : error ? (
              <div className="mt-[20px] text-[14px]">
                <p>Could not load this TikTok profile.</p>
                <button
                  type="button"
                  onClick={() => mutate()}
                  className="mt-[8px] font-semibold underline"
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                <div className="mt-[20px] flex items-center gap-[10px]">
                  <ImageWithFallback
                    fallbackSrc="/no-picture.jpg"
                    src={data?.avatarUrl || picture || '/no-picture.jpg'}
                    alt=""
                    width={42}
                    height={42}
                    className="h-[42px] w-[42px] rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-[17px] font-bold leading-[21px]">
                      {data?.name || name}
                    </h3>
                    <p className="truncate text-[12px] text-textColor/60">
                      @{data?.username || username}
                    </p>
                  </div>
                </div>
                <p className="mt-[15px] text-[12px] text-textColor/60">
                  Connected ·{' '}
                  {data?.verified === true
                    ? 'Verified by TikTok'
                    : data?.verified === false
                    ? 'No verification badge'
                    : 'Verification unavailable'}
                </p>
                <div className="mt-[16px] border-t border-tableBorder pt-[15px]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-textColor/60">
                    Bio
                  </p>
                  <p className="mt-[6px] whitespace-pre-wrap break-words text-[13px] leading-[19px]">
                    {data?.bio || 'No bio provided'}
                  </p>
                </div>
                {safeProfileUrl && (
                  <p
                    className="mt-[15px] truncate text-[12px] text-textColor/60"
                    title={safeProfileUrl}
                  >
                    {safeProfileUrl}
                  </p>
                )}
                <div className="mt-[18px] flex items-center gap-[8px]">
                  {safeProfileUrl ? (
                    <a
                      href={safeProfileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-[9px] bg-primary px-[12px] py-[9px] text-[12px] font-semibold text-white hover:opacity-80"
                    >
                      View on TikTok ↗
                    </a>
                  ) : (
                    <span className="text-[12px] text-textColor/60">
                      Profile link unavailable
                    </span>
                  )}
                  {safeProfileUrl && (
                    <button
                      type="button"
                      onClick={() => setCopied(copy(safeProfileUrl))}
                      className="rounded-[9px] px-[8px] py-[9px] text-[12px] font-semibold hover:bg-boxHover"
                    >
                      {copied ? 'Copied ✓' : 'Copy link'}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
