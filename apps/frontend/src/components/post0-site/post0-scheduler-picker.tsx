'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import {
  POST0_COMPARISONS,
  POST0_OVERVIEW,
  POST0_PICKER,
  POST0_PICKER_START,
  post0ComparisonLogo,
  type Post0PickerOption,
} from '@post0/frontend/components/post0-site/post0-comparisons';

const question = (id: string) => POST0_PICKER.find((item) => item.id === id)!;

const pickInfo = (pick: string) => {
  if (pick === 'post0' || pick === 'post0-pro')
    return {
      name: pick === 'post0' ? 'Post0 Free' : 'Post0 Pro',
      logo: '/post0/logo.svg',
      bestFor: POST0_OVERVIEW.bestFor,
      href: pick === 'post0' ? '/auth' : '/pricing',
      cta: pick === 'post0' ? 'Try Post0 free' : 'See Post0 pricing',
    };
  const tool = POST0_COMPARISONS.find((item) => item.slug === pick)!;
  return {
    name: tool.name,
    logo: post0ComparisonLogo(tool.slug),
    bestFor: tool.overview.bestFor,
    href: `/compare/${tool.slug}`,
    cta: `Post0 vs ${tool.name}`,
  };
};

const pickName = (pick: string) => pickInfo(pick).name;

// The whole decision tree, drawn from the same data the quiz uses.
const DecisionChart = ({ id, depth = 0 }: { id: string; depth?: number }) => {
  const item = question(id);
  return (
    <div className={depth ? 'mt-3 border-s-2 border-[#e5dfd5] ps-4' : ''}>
      <p className="font-semibold text-[#151515]">{item.question}</p>
      <ul className="mt-2 space-y-2">
        {item.options.map((option) => (
          <li key={option.label} className="text-sm leading-6 text-[#625f58]">
            <span className="text-[#151515]">{option.label}</span>
            {option.pick && (
              <>
                {' '}
                → <strong className="text-[#151515]">{pickName(option.pick)}</strong>
              </>
            )}
            {option.next && <DecisionChart id={option.next} depth={depth + 1} />}
          </li>
        ))}
      </ul>
    </div>
  );
};

export const Post0SchedulerPicker = () => {
  const [path, setPath] = useState<Post0PickerOption[]>([]);
  const [showChart, setShowChart] = useState(false);
  const last = path[path.length - 1];
  const result = last?.pick ? pickInfo(last.pick) : undefined;
  const current = result ? undefined : question(last?.next ?? POST0_PICKER_START);

  return (
    <div className="rounded-[12px] border border-[#e5dfd5] bg-white p-5 md:p-6">
      {current && (
        <fieldset>
          <legend className="text-lg font-semibold">{current.question}</legend>
          <div className="mt-4 grid gap-2">
            {current.options.map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => setPath([...path, option])}
                className="rounded-[8px] border border-[#e5dfd5] px-4 py-3 text-start leading-6 hover:border-[#151515]"
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {result && (
        <div aria-live="polite">
          <p className="text-xs uppercase text-[#78716c]">Our pick for you</p>
          <div className="mt-2 flex items-center gap-3">
            <Image
              src={result.logo}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 rounded-[6px] object-contain"
            />
            <p className="text-2xl font-bold">{result.name}</p>
          </div>
          <p className="mt-2 leading-7 text-[#625f58]">{result.bestFor}</p>
          <p className="mt-5 text-sm font-semibold">Why</p>
          <ol className="mt-2 space-y-2 text-sm leading-6 text-[#3f3b35]">
            {path.map((step) => (
              <li key={step.label} className="flex gap-3">
                <span aria-hidden className="text-[#78716c]">
                  ✓
                </span>
                <span>
                  <span className="font-semibold">{step.label}.</span> {step.why}
                </span>
              </li>
            ))}
          </ol>
          <Link
            href={result.href}
            className="mt-6 inline-flex rounded-full bg-[#151515] px-5 py-2.5 text-sm font-semibold text-white"
          >
            {result.cta}
          </Link>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {path.length > 0 && (
          <button
            type="button"
            onClick={() => setPath([])}
            className="font-semibold underline underline-offset-4"
          >
            Start over
          </button>
        )}
        <button
          type="button"
          aria-expanded={showChart}
          onClick={() => setShowChart(!showChart)}
          className="text-[#625f58] underline decoration-[#d9d4ca] underline-offset-4 hover:text-[#151515]"
        >
          {showChart ? 'Hide how we decide' : 'See how we decide'}
        </button>
      </div>
      {showChart && (
        <div className="mt-4 rounded-[8px] bg-[#fbfaf7] p-4">
          <p className="mb-4 text-sm leading-6 text-[#625f58]">
            The questions go top to bottom, and the first answer that names a
            tool decides. We make Post0, so we only pick it when it fits.
          </p>
          <DecisionChart id={POST0_PICKER_START} />
        </div>
      )}
    </div>
  );
};
