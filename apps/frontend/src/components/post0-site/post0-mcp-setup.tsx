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
