'use client';

import { FC } from 'react';
import clsx from 'clsx';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import {
  ComposerLayoutProps,
  ComposerSection,
} from '@gitroom/frontend/components/design/types';
import {
  CloseGlyph,
  Eyebrow,
  RoundButton,
} from '@gitroom/frontend/components/design/primitives';

const Section: FC<{
  number: number;
  section: ComposerSection;
  grow?: boolean;
}> = ({ number, section, grow }) => (
  <section className={clsx('flex flex-col gap-[10px]', grow && 'flex-1')}>
    <div className="flex items-center gap-[10px] min-h-[32px]">
      <span className="text-[15px] font-[600] text-[var(--post0-placeholder)] tabular-nums">
        {number}
      </span>
      <h2 className="flex-1 text-[17px] font-[700] tracking-[-0.01em] text-[var(--post0-ink)]">
        {section.label}
      </h2>
      {section.accessory}
    </div>
    {section.children}
  </section>
);

export const ComposerLayout: FC<ComposerLayoutProps> = ({
  title,
  onClose,
  sections,
  pinned,
  settings,
  showSettings,
  preview,
  footerStart,
  footerEnd,
}) => {
  const t = useT();
  return (
    <div className="composer flex flex-1 flex-col min-h-0 bg-[var(--post0-canvas)] text-[var(--post0-ink)] rounded-[28px] shadow-[0_24px_64px_rgba(36,43,46,0.14)]">
      <header className="flex items-center gap-[16px] px-[32px] pt-[28px] pb-[20px]">
        <div className="flex-1 min-w-0 flex items-center gap-[12px] text-[30px] leading-[1.1] font-[800] tracking-[-0.03em]">
          {title}
        </div>
        <RoundButton label={t('close', 'Close')} onClick={onClose}>
          <CloseGlyph />
        </RoundButton>
      </header>
      <div className="flex-1 min-h-0 flex gap-[24px] px-[32px]">
        <div className="flex-1 min-w-0 flex flex-col gap-[20px] pe-[8px]">
          <div
            className={clsx(
              'flex-1 relative -me-[8px]',
              showSettings && 'hidden'
            )}
          >
            <div
              id="social-content"
              className="absolute top-0 start-0 w-full h-full flex flex-col gap-[28px] pe-[8px] pb-[8px] overflow-x-hidden overflow-y-auto scrollbar scrollbar-thumb-newColColor scrollbar-track-transparent"
            >
              {sections.map((section, index) => (
                <Section
                  key={index}
                  number={index + 1}
                  section={section}
                  grow={index === sections.length - 1}
                />
              ))}
            </div>
          </div>
          {settings}
          {pinned && <Section number={sections.length + 1} section={pinned} />}
        </div>
        <div className="composer-preview w-[min(480px,40%)] shrink-0 flex flex-col gap-[10px]">
          <div className="min-h-[32px] flex items-center">
            <Eyebrow className="text-[var(--post0-muted)] tracking-[0.18em]">
              {t('post_preview', 'Post Preview')}
            </Eyebrow>
          </div>
          <div className="flex-1 relative bg-white border border-[var(--post0-hair)] rounded-[20px] overflow-hidden">
            {preview}
          </div>
        </div>
      </div>
      <footer className="mt-[20px] flex items-center gap-[12px] px-[32px] py-[18px] border-t border-[var(--post0-hair)]">
        <div className="flex-1 flex items-center">{footerStart}</div>
        {footerEnd}
      </footer>
    </div>
  );
};
