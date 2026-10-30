'use client';

import { FC } from 'react';
import { ModalHeaderProps } from '@gitroom/frontend/components/design/types';
import {
  CloseGlyph,
  RoundButton,
} from '@gitroom/frontend/components/design/primitives';

export const ModalHeader: FC<ModalHeaderProps> = ({
  title,
  showClose,
  onClose,
}) => (
  <div className="flex items-start gap-[16px]">
    <div className="flex-1 min-w-0 pt-[2px] text-[28px] leading-[1.15] font-[800] tracking-[-0.03em] text-[var(--post0-ink)]">
      {title}
    </div>
    {showClose && (
      <RoundButton label="Close" onClick={onClose}>
        <CloseGlyph />
      </RoundButton>
    )}
  </div>
);
