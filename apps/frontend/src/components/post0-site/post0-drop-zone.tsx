'use client';

import { type ReactNode, useState } from 'react';

// The upload area of the free tools: a label around a hidden file input, so a
// click, a keyboard press or a drop all pick a file. Children draw on top of
// the area (a preview, overlays); `Post0DropPrompt` is the shared prompt.
export const Post0DropZone = ({
  accept,
  onFile,
  className,
  draggingClassName,
  idleClassName,
  children,
}: {
  accept: string;
  onFile: (file?: File) => void;
  className: string;
  draggingClassName: string;
  idleClassName: string;
  children: ReactNode;
}) => {
  const [dragging, setDragging] = useState(false);
  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onFile(event.dataTransfer.files?.[0]);
      }}
      className={`${className} ${dragging ? draggingClassName : idleClassName}`}
    >
      {children}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          // Lets the same file be picked again, e.g. after an error.
          event.target.value = '';
        }}
      />
    </label>
  );
};

// An upload icon, a line of text and a "Choose file" button. The button is a
// span inside the label, so pressing it opens the file picker.
export const Post0DropPrompt = ({
  title,
  hint,
  onDark = false,
}: {
  title: string;
  hint?: string;
  onDark?: boolean;
}) => (
  <span className="flex flex-col items-center gap-3 text-center">
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={onDark ? 'text-white/80' : 'text-[#78716c]'}
    >
      <path d="M12 16V4M7 9l5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
    <span
      className={`text-sm font-semibold ${onDark ? 'text-white' : 'text-[#151515]'}`}
    >
      {title}
    </span>
    <span
      className={`inline-flex h-10 items-center rounded-full px-5 text-sm font-semibold ${
        onDark ? 'bg-white text-[#151515]' : 'bg-post0-ink text-white'
      }`}
    >
      Choose file
    </span>
    {hint && (
      <span
        className={`text-xs ${onDark ? 'text-white/70' : 'text-[#78716c]'}`}
      >
        {hint}
      </span>
    )}
  </span>
);
