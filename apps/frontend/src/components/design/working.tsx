'use client';

import { FC, useEffect, useState } from 'react';

// What a tool shows between the press and its answer: the real steps of that
// tool, one at a time, and then the number counting up

const STEP_TIME = 550;
// an answer that is quicker than this would flash past
const SHORTEST = 1800;
const COUNT_TIME = 700;

const stillScreen = () =>
  !window.matchMedia ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A quick answer waits until the steps were seen, a slow one waits for nothing
export const seen = async <T,>(answer: Promise<T>): Promise<T> => {
  if (!stillScreen()) {
    await Promise.all([
      // the caller hears of a failure from the return
      answer.catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, SHORTEST)),
    ]);
  }
  return answer;
};

// Nobody knows how far the server is, so there is no percentage and no step is
// called done. The last step stays until the answer is in
export const Working: FC<{ steps: string[] }> = ({ steps }) => {
  const [step, setStep] = useState(0);
  const last = step >= steps.length - 1;
  useEffect(() => {
    if (last) {
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), STEP_TIME);
    return () => clearTimeout(timer);
  }, [step, last]);

  return (
    <div
      role="status"
      className="flex min-h-[220px] flex-col items-center justify-center gap-[22px] text-center"
    >
      <p
        key={step}
        className="text-[20px] leading-[1.3] font-[600] [overflow-wrap:anywhere] motion-safe:animate-fadeIn"
      >
        {steps[Math.min(step, steps.length - 1)]}
      </p>
      <div
        aria-hidden="true"
        className="h-[6px] w-[220px] overflow-hidden rounded-full bg-post0-fill-strong"
      >
        <div className="h-full w-[40%] rounded-full bg-post0-ink animate-working motion-reduce:hidden" />
      </div>
    </div>
  );
};

export const CountUp: FC<{ to: number }> = ({ to }) => {
  // what is on screen, null when it is the number itself
  const [now, setNow] = useState<number | null>(() =>
    stillScreen() ? null : 0
  );
  useEffect(() => {
    if (stillScreen()) {
      return;
    }
    const start = performance.now();
    let frame = 0;
    const draw = (time: number) => {
      const part = Math.min(1, Math.max(0, (time - start) / COUNT_TIME));
      setNow(part < 1 ? Math.round(to * (1 - (1 - part) ** 3)) : null);
      if (part < 1) {
        frame = requestAnimationFrame(draw);
      }
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [to]);

  return now === null ? (
    <>{to}</>
  ) : (
    <>
      <span aria-hidden="true">{now}</span>
      <span className="sr-only">{to}</span>
    </>
  );
};
