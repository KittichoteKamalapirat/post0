'use client';

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import clsx from 'clsx';
import {
  Check,
  Moving,
} from '@post0/frontend/components/post0-site/post0-steps';
import { PlatformIcon } from '@post0/frontend/components/ui/platform.icon.component';

// The moving scenes of the founder home page. As in post0-steps.tsx, platform
// icons stay still at full size and opacity (brand rules), and without motion
// or scripts every scene shows its finished state.

const once = (name: string, delay = 0, duration = 0.5): CSSProperties => ({
  animationName: name,
  animationDuration: `${duration}s`,
  animationFillMode: 'both',
  animationTimingFunction: 'ease-out',
  animationDelay: `${delay}s`,
});

const finished = '[&_*]:!animate-none';
const paused = '[&_*]:![animation-play-state:paused]';

const PLAYS_FROM = 0.25;

// undefined until the browser has looked, so the server sends finished scenes
const useInView = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<number>();
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.intersectionRatio),
      { threshold: [0, PLAYS_FROM] }
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return { ref, visible };
};

// Plays the scene inside it once, when the visitor scrolls to it
export const Post0PlayInView = ({ children }: { children: ReactNode }) => {
  const { ref, visible } = useInView();
  const [state, setState] = useState<'finished' | 'waiting' | 'playing'>(
    'finished'
  );
  const looked = useRef(false);
  useEffect(() => {
    if (visible === undefined) {
      return;
    }
    // already on screen when the page loads: leave it as it is
    if (!looked.current) {
      looked.current = true;
      if (visible === 0) {
        setState('waiting');
      }
      return;
    }
    if (visible >= PLAYS_FROM) {
      setState((now) => (now === 'waiting' ? 'playing' : now));
    }
  }, [visible]);
  return (
    <div
      ref={ref}
      className={clsx(
        state === 'finished' && finished,
        state === 'waiting' && paused
      )}
    >
      {children}
    </div>
  );
};

export const Post0Appear = ({
  delay,
  className,
  children,
}: {
  delay?: number;
  className?: string;
  children: ReactNode;
}) => (
  <Moving className={className} style={once('post0-demo-rise', delay)}>
    {children}
  </Moving>
);

export const Post0GrowingBar = ({
  width,
  delay,
  className,
}: {
  width: string;
  delay: number;
  className: string;
}) => (
  <Moving
    className={`block h-5 origin-left rounded-[6px] ${className}`}
    style={{ width, ...once('post0-demo-grow', delay, 0.9) }}
  />
);

const hook = 'Still paying for a “free” trial?';
const STEP_SECONDS = 5;

const label = 'block text-sm text-post0-muted';
const big =
  'mt-1 block text-xl font-bold leading-tight tracking-[-0.02em] lg:text-2xl';
const row =
  'flex min-h-[52px] items-center gap-3 border-t border-post0-line py-2.5 text-[15px] font-semibold';

const channels = [
  {
    identifier: 'tiktok',
    name: 'TikTok',
    check: 'You chose who can watch',
  },
  {
    identifier: 'instagram',
    name: 'Instagram',
    check: 'The caption fits',
  },
  {
    identifier: 'youtube',
    name: 'YouTube',
    check: 'It has a title',
  },
];

const FindScene = () => (
  <>
    <span className={label}>Someone asks on Reddit</span>
    <span className={big}>
      “How do you remember which free trials to cancel?”
    </span>
    <Post0Appear
      delay={1.2}
      className="mt-5 block border-t border-post0-line pt-4"
    >
      <span className={label}>Your next video</span>
      <span className={big}>Show the three trials you forgot</span>
    </Post0Appear>
  </>
);

const MakeScene = () => (
  <>
    <span className={label}>You add a recording of your app</span>
    <span className={big}>recording.mov</span>
    <Post0Appear
      delay={0.7}
      className="mt-5 block border-t border-post0-line pt-4"
    >
      <span className={label}>Post0 drafts the first line</span>
      <span className={big}>{hook}</span>
    </Post0Appear>
    <Post0Appear
      delay={2.4}
      className="mt-3 block text-sm font-semibold text-post0-green-ink"
    >
      You can change any word
    </Post0Appear>
  </>
);

const AddScene = () => (
  <>
    <span className={label}>You add your video once</span>
    <span className={big}>demo.mp4</span>
    <Post0Appear
      delay={0.8}
      className="mt-5 block border-t border-post0-line pt-4"
    >
      <span className={label}>And write one caption</span>
      <span className="mt-1 block text-lg font-semibold leading-7">
        See every trial that is about to charge you.
      </span>
    </Post0Appear>
  </>
);

const CheckScene = () => (
  <>
    <span className={`${label} mb-3`}>What each platform needs</span>
    {channels.map((channel, index) => (
      <span key={channel.identifier} className={row}>
        <span className="flex w-[42px] shrink-0 justify-center">
          <PlatformIcon identifier={channel.identifier} size={29} />
        </span>
        {channel.check}
        <Moving
          className="ml-auto"
          style={once('post0-demo-pop', 0.6 + index * 0.7, 0.3)}
        >
          <Check />
        </Moving>
      </span>
    ))}
  </>
);

const PostScene = ({ platformCount }: { platformCount: number }) => (
  <>
    <span className={`${label} mb-3`}>It goes out everywhere</span>
    {channels.map((channel, index) => (
      <span key={channel.identifier} className={row}>
        <span className="flex w-[42px] shrink-0 justify-center">
          <PlatformIcon identifier={channel.identifier} size={29} />
        </span>
        {channel.name}
        <span className="relative ml-auto h-6 w-[84px]">
          <Moving
            className="absolute right-0 text-post0-muted opacity-0"
            style={once('post0-demo-out', 0.9 + index * 0.6, 0.2)}
          >
            <span aria-hidden="true">Posting…</span>
          </Moving>
          <Moving
            className="absolute right-0 flex items-center gap-1.5 text-post0-green-ink"
            style={once('post0-demo-pop', 1.1 + index * 0.6, 0.3)}
          >
            <Check />
            Posted
          </Moving>
        </span>
      </span>
    ))}
    <span className="block border-t border-post0-line pt-3 text-sm text-post0-muted">
      And {platformCount - channels.length} more platforms
    </span>
  </>
);

const AskScene = () => (
  <>
    <span className={label}>Does AI recommend you?</span>
    <span className={`${big} text-post0-amber-ink`}>
      Sometimes, 1 of 6 answers
    </span>
    <span className="mt-4 grid grid-cols-6 gap-2">
      {[0, 1, 2, 3, 4, 5].map((answer) => (
        <Moving
          key={answer}
          className={`h-9 rounded-[8px] ${
            answer === 2 ? 'bg-post0-score-good' : 'bg-post0-fill-strong'
          }`}
          style={once('post0-demo-pop', 0.3 + answer * 0.25, 0.3)}
        />
      ))}
    </span>
    <Post0Appear
      delay={2.2}
      className="mt-5 block border-t border-post0-line pt-4"
    >
      <span className={label}>Next step</span>
      <span className="mt-1 block text-lg font-semibold leading-7">
        Make a video that compares you with the app it names
      </span>
    </Post0Appear>
  </>
);

const SampleVideo = ({
  hookShown,
  writing,
  turn,
}: {
  hookShown: boolean;
  writing: boolean;
  turn: number;
}) => (
  <div
    role="img"
    aria-label="Example video for a subscription app, with the opening line: Still paying for a free trial?"
    className="mx-auto flex aspect-[9/16] w-full max-w-[200px] flex-col items-center overflow-hidden rounded-[30px] border-[7px] border-post0-ink bg-[#e8b04a] px-3 pt-6 text-center md:max-w-[270px] md:px-4 md:pt-8"
  >
    <p
      className={`text-lg font-bold leading-[1.45] tracking-[-0.02em] md:text-2xl ${
        hookShown ? '' : 'invisible'
      }`}
    >
      <Moving
        key={writing ? turn : 'resting'}
        className="block"
        style={writing ? once('post0-demo-rise', 1.4) : {}}
      >
        <span className="rounded-[8px] bg-post0-ink box-decoration-clone px-2 py-1 text-white">
          {hook}
        </span>
      </Moving>
    </p>
    <div className="mt-auto w-[88%] rounded-t-[22px] bg-white px-3 pb-4 pt-3 text-left text-xs md:px-4 md:pb-6 md:pt-4 md:text-sm">
      <p className="text-post0-muted">Ending this week</p>
      <p className="text-xl font-bold tracking-[-0.03em] md:text-2xl">
        3 trials
      </p>
      {[
        ['Music', 'Tue'],
        ['Design tool', 'Thu'],
        ['TV', 'Sat'],
      ].map(([name, day]) => (
        <p
          key={name}
          className="mt-2 flex justify-between border-t border-post0-line pt-2"
        >
          {name} <span className="font-semibold">{day}</span>
        </p>
      ))}
    </div>
  </div>
);

export const Post0FounderDemo = ({
  listening,
  create,
  seo,
  platformCount,
}: {
  listening: boolean;
  create: boolean;
  seo: boolean;
  platformCount: number;
}) => {
  const steps = [
    ...(listening
      ? [{ id: 'find', title: 'Find a question', scene: <FindScene /> }]
      : []),
    create
      ? { id: 'make', title: 'Make the video', scene: <MakeScene /> }
      : { id: 'add', title: 'Add your video', scene: <AddScene /> },
    { id: 'check', title: 'Check it', scene: <CheckScene /> },
    {
      id: 'post',
      title: 'Post it',
      scene: <PostScene platformCount={platformCount} />,
    },
    ...(seo ? [{ id: 'ask', title: 'Ask AI', scene: <AskScene /> }] : []),
  ];
  const { ref, visible } = useInView();
  const [stopped, setStopped] = useState(false);
  // turn goes up each time a step starts, so that its scene plays again
  const [{ current, turn }, setStep] = useState({ current: 0, turn: 0 });
  const show = (index: number) =>
    setStep((step) => ({ current: index, turn: step.turn + 1 }));
  const makeIndex = steps.findIndex((step) => step.id === 'make');

  return (
    <div
      ref={ref}
      className={clsx(
        'mx-auto max-w-5xl',
        visible === undefined && finished,
        (stopped || (visible !== undefined && visible < PLAYS_FROM)) && paused
      )}
    >
      <ol className="flex gap-2 md:gap-4">
        {steps.map((step, index) => (
          <li key={step.id} className="flex-1">
            <button
              type="button"
              aria-current={index === current ? 'step' : undefined}
              onClick={() => {
                setStopped(false);
                show(index);
              }}
              className="flex min-h-[44px] w-full flex-col gap-2 rounded-[6px] pt-2 text-left text-[13px] font-semibold leading-tight text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white md:text-base"
            >
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/35">
                {index === current && (
                  <span
                    key={turn}
                    className="block h-full origin-left bg-white motion-reduce:!animate-none"
                    style={{
                      ...once('post0-demo-grow', 0, STEP_SECONDS),
                      animationTimingFunction: 'linear',
                    }}
                    onAnimationEnd={() => show((current + 1) % steps.length)}
                  />
                )}
              </span>
              {step.title}
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-6 grid gap-5 md:mt-8 md:grid-cols-[1fr_270px] md:items-center md:gap-10">
        {/* every scene takes the same place, so the page never jumps */}
        <div className="grid rounded-[20px] bg-white p-5 md:p-8">
          {steps.map((step, index) => (
            <div
              key={step.id}
              className={clsx(
                'col-start-1 row-start-1 self-center',
                index !== current && 'invisible'
              )}
            >
              <div key={index === current ? turn : 'resting'}>{step.scene}</div>
            </div>
          ))}
        </div>
        <SampleVideo
          hookShown={current >= makeIndex}
          writing={current === makeIndex}
          turn={turn}
        />
      </div>
      <div className="mt-4 flex min-h-[44px] items-center justify-center gap-4 text-sm text-white">
        <p>Example app with sample numbers</p>
        <button
          type="button"
          onClick={() => setStopped(!stopped)}
          className="min-h-[44px] px-2 font-semibold underline underline-offset-4 motion-reduce:hidden"
        >
          {stopped ? 'Play' : 'Pause'}
        </button>
      </div>
    </div>
  );
};
