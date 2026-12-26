import Image from 'next/image';
import { Post0CopyButton } from '@post0/frontend/components/post0-site/post0-copy-button';
import { POST0_MCP_URL } from '@post0/frontend/components/post0-site/post0-assistants';

// Shared pieces of /mcp and the /mcp/<slug> assistant guides.

// Backticks in a sentence mark text to show as code, such as a command or path.
export const withInlineCode = (text: string) =>
  text.split('`').map((part, index) =>
    index % 2 ? (
      <code
        key={index}
        className="rounded-[4px] bg-[#f4f1ea] px-1.5 py-0.5 text-[0.9em] text-[#151515]"
      >
        {part}
      </code>
    ) : (
      part
    )
  );

// Lets the URL wrap after a slash, never inside a word or after a hyphen.
const urlWithBreaks = (url: string) =>
  url.split(/(?<=[a-z0-9]\/)/i).map((part, index) => (
    <span key={index} className="whitespace-nowrap">
      {index > 0 && <wbr />}
      {part}
    </span>
  ));

export const Post0McpUrlBox = () => (
  <div className="mt-8 rounded-[12px] border border-[#e5dfd5] bg-white p-5">
    <p className="text-sm font-semibold uppercase tracking-wide text-[#625f58]">
      MCP server URL
    </p>
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <code className="min-w-0 break-words text-lg font-semibold">
        {urlWithBreaks(POST0_MCP_URL)}
      </code>
      <Post0CopyButton
        text={POST0_MCP_URL}
        label="Copy URL"
        className="border-[#d9d4ca] bg-white text-[#151515] hover:bg-[#f4f1ea]"
      />
    </div>
  </div>
);

export const Post0CodeBlock = ({
  label,
  code,
}: {
  label: string;
  code: string;
}) => (
  <div className="mt-4 rounded-[8px] bg-[#151515] text-[#fbfaf7]">
    <div className="flex items-center justify-between gap-3 border-b border-white/10 py-2 pe-3 ps-4">
      <span className="text-xs text-[#a8a29e]">{label}</span>
      <Post0CopyButton
        text={code}
        className="border-white/20 bg-transparent text-white hover:bg-white/10"
      />
    </div>
    <pre className="whitespace-pre-wrap p-4 text-sm leading-6 [overflow-wrap:anywhere]">
      <code>{code}</code>
    </pre>
  </div>
);

export const Post0SetupSteps = ({
  steps,
  codeLabel,
  code,
}: {
  steps: string[];
  codeLabel?: string;
  code?: string;
}) => (
  <>
    <ol className="mt-3 list-decimal space-y-2 ps-6 leading-7 text-[#625f58]">
      {steps.map((step) => (
        <li key={step}>{withInlineCode(step)}</li>
      ))}
    </ol>
    {code && <Post0CodeBlock label={codeLabel || 'Code'} code={code} />}
  </>
);

// The AI apps Post0 has setup steps for, fanned around the Post0 mark
// (after honeydewcook.com's banner). Used on the homepage and on /mcp.
const fanApps = [
  { name: 'Claude', src: '/post0/ai/claude.svg', tilt: '-rotate-6' },
  { name: 'ChatGPT', src: '/post0/ai/openai.svg', tilt: 'rotate-3 z-10' },
  { name: 'Codex', src: '/post0/ai/codex.svg', tilt: '-rotate-3 z-10' },
  { name: 'Cursor', src: '/post0/ai/cursor.svg', tilt: 'rotate-6' },
];
const fanShadow = 'shadow-[0_1px_2px_rgba(21,21,21,0.06),0_4px_12px_rgba(21,21,21,0.08)]';
const FanTile = ({ src, tilt }: Pick<(typeof fanApps)[number], 'src' | 'tilt'>) => (
  <span
    className={`relative -ml-3 grid h-14 w-14 flex-none place-items-center rounded-[15px] bg-white first:ml-0 ${fanShadow} ${tilt}`}
  >
    <Image src={src} alt="" width={28} height={28} className="h-7 w-7" />
  </span>
);

export const Post0AssistantLogos = ({ className = '' }: { className?: string }) => (
  <div
    role="img"
    aria-label={`Works with ${fanApps.map((app) => app.name).join(', ')}`}
    className={`flex items-center ${className}`}
  >
    {fanApps.slice(0, 2).map((app) => (
      <FanTile key={app.name} src={app.src} tilt={app.tilt} />
    ))}
    <span className="relative z-20 -ml-3 grid h-[76px] w-[76px] flex-none place-items-center overflow-hidden rounded-[21px] bg-white shadow-[0_1px_3px_rgba(21,21,21,0.08),0_8px_20px_rgba(21,21,21,0.10)]">
      <Image src="/post0/logo.svg" alt="" width={76} height={76} className="h-full w-full" />
    </span>
    {fanApps.slice(2).map((app) => (
      <FanTile key={app.name} src={app.src} tilt={app.tilt} />
    ))}
  </div>
);
