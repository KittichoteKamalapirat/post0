'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';

// A small "Copy" button for text a visitor has to paste somewhere else, such
// as a URL or a command. Public pages have no toaster, so it says "Copied" on
// the button itself.
export const Post0CopyButton = ({
  text,
  label = 'Copy',
  icon,
  className = '',
}: {
  text: string;
  label?: string;
  icon?: ReactNode;
  className?: string;
}) => {
  const [copied, setCopied] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // no state update after the button is gone
  useEffect(() => () => clearTimeout(timeout.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(timeout.current);
      timeout.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition-colors ${className}`}
    >
      {icon}
      {copied ? 'Copied' : label}
      <span className="sr-only" aria-live="polite">
        {copied ? ' to clipboard' : ''}
      </span>
    </button>
  );
};
