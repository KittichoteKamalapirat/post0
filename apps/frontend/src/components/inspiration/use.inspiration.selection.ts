'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Inspiration,
  platformLabel,
} from '@post0/frontend/components/inspiration/inspiration.types';

export type CopyState = 'idle' | 'copied' | 'blocked';

// The prompt a person pastes into Claude or Codex. It is written for the
// assistant, so it stays in English whatever language the app shows.
export const buildPrompt = (items: Inspiration[]) =>
  [
    `Read these ${items.length} saved videos from my Post0 Inspiration page and suggest 5 video ideas for my channels. For each idea, say which saved video it borrows from and what it borrows.`,
    '',
    ...items.map((item) =>
      [
        `- ${item.title || `${platformLabel(item.platform)} video`}${
          item.author ? ` by @${item.author}` : ''
        } (${platformLabel(item.platform)}) ${item.url}`,
        `  Why I saved it: ${item.note?.trim() || 'no note'}`,
      ].join('\n')
    ),
  ].join('\n');

// The videos ticked on the board. A tick survives a filter change, so each
// one keeps the copy it was ticked with; what is current in the list wins
// when it is still there, so a note edited after ticking is the one copied.
export const useInspirationSelection = (loaded: Inspiration[]) => {
  const [picked, setPicked] = useState<Map<string, Inspiration>>(new Map());
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const selected = useMemo(() => {
    const current = new Map(loaded.map((item) => [item.id, item]));
    return [...picked.values()].map((item) => current.get(item.id) ?? item);
  }, [picked, loaded]);

  const toggle = useCallback((item: Inspiration) => {
    setPicked((previous) => {
      const next = new Map(previous);
      if (!next.delete(item.id)) {
        next.set(item.id, item);
      }
      return next;
    });
  }, []);

  const drop = useCallback((id: string) => {
    setPicked((previous) => {
      if (!previous.has(id)) {
        return previous;
      }
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
  }, []);

  const clear = useCallback(() => setPicked(new Map()), []);

  const copy = useCallback(async () => {
    let next: CopyState = 'copied';
    try {
      await navigator.clipboard.writeText(buildPrompt(selected));
    } catch {
      next = 'blocked';
    }
    setCopyState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopyState('idle'), 1800);
  }, [selected]);

  return {
    selected,
    isSelected: (id: string) => picked.has(id),
    toggle,
    drop,
    clear,
    copy,
    copyState,
  };
};
