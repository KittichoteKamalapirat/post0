'use client';

import {
  FC,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import clsx from 'clsx';
import { Check, Pause, Play, UserRound, X } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  ENDING_SECONDS,
  FORMAT_LOOKS,
  OPENING_SECONDS,
  recordingHalves,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import {
  CAPTION_LOOK,
  Draft,
} from '@post0/frontend/components/create/create.types';

// The preview is the video drawn by the browser: the same places and sizes as
// app.recording.renderer.ts, in pixels of its 1080x1920 frame
export const px = (value: number) => `${(value / 1080) * 100}cqw`;
const HEIGHT = 1920;
const TEXT_TOP = 190;
const TEXT_WIDTH = 860;
const SCREEN = { top: 540, width: 900, height: 1300 };
// an opening that compares
const BADGE = 110;
// a numbered step
const NUMBER = 104;
const HALF = 960;
// how much closer the picture of an opening comes
const PICTURE_ZOOM = 0.1;
const SIZES = {
  opening: { height: 560, sizes: [104, 92, 80, 70, 60, 50] },
  scene: { height: 300, sizes: [84, 76, 68, 60, 52, 44] },
  // stays clear of its number
  step: { height: 280, sizes: [84, 76, 68, 60, 52, 44] },
  comment: { height: 460, width: 760, sizes: [84, 76, 68, 60, 52, 44] },
  ending: { height: 700, sizes: [112, 100, 88, 76, 64, 52] },
  // create.list.tsx
  hook: { height: 1130, sizes: [160, 140, 120, 100, 86, 74, 62] },
  hookPicture: { height: 510, sizes: [160, 140, 120, 100, 86, 74, 62] },
  listTitle: { height: 172, width: 940, sizes: [76, 68, 60, 52, 44, 38, 32] },
  row: { height: 308, width: 94, sizes: [56, 46, 38, 32, 26, 22, 18] },
  thing: { height: 284, width: 192, sizes: [46, 40, 34, 29, 25, 21] },
  thingPicture: { height: 74, width: 192, sizes: [30, 27, 24, 21] },
  listEnding: { height: 112, width: 880, sizes: [50, 44, 38, 33, 28, 24] },
  // create.slides.tsx
  title: { height: 1040, sizes: [132, 116, 100, 86, 74, 62] },
  numbered: { height: 910, sizes: [132, 116, 100, 86, 74, 62] },
  titlePicture: { height: 460, sizes: [92, 82, 72, 62, 54, 46] },
  numberedPicture: { height: 330, sizes: [92, 82, 72, 62, 54, 46] },
} satisfies Record<string, { height: number; width?: number; sizes: number[] }>;

const useIsoLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

// The words in the largest size that fits their place
export const Words: FC<{
  text: string;
  look: string;
  kind: keyof typeof SIZES;
}> = ({ text, look, kind }) => {
  const {
    height,
    width = TEXT_WIDTH,
    sizes,
  }: { height: number; width?: number; sizes: number[] } = SIZES[kind];
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(sizes[0]);

  useIsoLayoutEffect(() => {
    const element = box.current!;
    const frame =
      element.closest<HTMLElement>('[data-frame]')!.offsetWidth / 1080;
    // a long word makes the words smaller, and only breaks when nothing fits
    element.style.overflowWrap = 'normal';
    const fits = sizes.find((candidate) => {
      element.style.fontSize = px(candidate);
      return (
        element.scrollHeight <= height * frame + 1 &&
        element.scrollWidth <= element.offsetWidth + 1
      );
    });
    const next = fits ?? sizes[sizes.length - 1];
    element.style.overflowWrap = fits ? 'normal' : 'anywhere';
    element.style.fontSize = px(next);
    setSize(next);
  }, [text, kind]);

  return (
    <div
      ref={box}
      className="shrink-0 text-center font-[800] leading-[1.36]"
      style={{
        width: `calc(${px(width)} + 0.72em)`,
        fontSize: px(size),
      }}
    >
      <span
        className={clsx(
          'px-[0.36em] py-[0.08em] rounded-[0.22em] [box-decoration-break:clone] [-webkit-box-decoration-break:clone]',
          look
        )}
      >
        {text}
      </span>
    </div>
  );
};

const Badge: FC<{ good?: boolean }> = ({ good }) => {
  const Mark = good ? Check : X;
  return (
    <div
      className={clsx(
        'rounded-full flex items-center justify-center text-white',
        good ? 'bg-[#1f8a5b]' : 'bg-[#d1333d]'
      )}
      style={{ width: px(BADGE), height: px(BADGE) }}
    >
      <Mark className="w-[66%] h-[66%]" strokeWidth={4} aria-hidden />
    </div>
  );
};

export const StepNumber: FC<{ number: number }> = ({ number }) => (
  <div
    className="shrink-0 rounded-full bg-[#242b2e] text-white font-[800] flex items-center justify-center"
    style={{ width: px(NUMBER), height: px(NUMBER), fontSize: px(62) }}
  >
    {number}
  </div>
);

export const CreatePreview: FC<{
  draft: Draft;
  // the scene whose words are being edited
  scene: number;
  onScene: (scene: number) => void;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
  // a new voice is being recorded, so the last one stays silent
  quiet: boolean;
}> = ({ draft, scene, onScene, playing, onPlaying, quiet }) => {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const [recording, setRecording] = useState({
    length: 10,
    width: 9,
    height: 19.5,
  });
  const [unplayable, setUnplayable] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const path = draft.recording?.path;

  useEffect(() => setUnplayable(false), [path]);

  const { halves, starts, total } = useMemo(() => {
    const halves = recordingHalves(recording.length);
    const starts = [
      0,
      OPENING_SECONDS,
      OPENING_SECONDS + halves.seconds,
      OPENING_SECONDS + halves.seconds * 2,
    ];
    return { halves, starts, total: starts[3] + ENDING_SECONDS };
  }, [recording.length]);

  // a paused scene shows what it looks like once everything has arrived
  const time = playing
    ? elapsed
    : scene === 0
    ? OPENING_SECONDS
    : starts[scene];

  const seek = useCallback(
    (index: number, play: boolean) => {
      const element = video.current;
      if (!element) {
        return;
      }
      const inRecording = index === 1 || index === 2;
      element.currentTime = inRecording
        ? halves.starts[index - 1]
        : halves.used / 2;
      element.playbackRate = halves.speed;
      if (play && inRecording) {
        element.play()?.catch(() => undefined);
      } else {
        element.pause();
      }
    },
    [halves]
  );

  useEffect(() => {
    seek(scene, playing);
  }, [scene, playing, seek]);

  useEffect(() => {
    if (!playing) {
      return;
    }
    const began = performance.now() - starts[scene] * 1000;
    let current = scene;
    let frame = requestAnimationFrame(function tick() {
      const now = (performance.now() - began) / 1000;
      if (now >= total) {
        onPlaying(false);
        onScene(0);
        return;
      }
      setElapsed(now);
      const next = starts.filter((start) => now >= start).length - 1;
      if (next !== current) {
        current = next;
        onScene(next);
      }
      // a short recording holds the last frame of its half
      const element = video.current;
      if (
        element &&
        (current === 1 || current === 2) &&
        element.currentTime >= halves.starts[current - 1] + halves.used
      ) {
        element.pause();
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, starts, total]);

  // the preview always plays from the beginning
  useEffect(() => {
    const element = voice.current;
    if (element && playing && !quiet) {
      element.currentTime = 0;
      element.play()?.catch(() => undefined);
    }
    return () => element?.pause();
  }, [playing, quiet]);

  // a changed video starts again from a still
  useEffect(() => onPlaying(false), [draft]);

  const scale = Math.min(
    SCREEN.width / recording.width,
    SCREEN.height / recording.height
  );
  const phone = {
    width: recording.width * scale,
    height: recording.height * scale,
    top:
      SCREEN.top + Math.max(0, SCREEN.height - recording.height * scale) * 0.35,
  };
  const look = FORMAT_LOOKS[draft.format];
  const commenting = scene === 0 && !!look.comment;
  const picturing = scene === 0 && !!look.picture;
  const picture = draft.pictures?.[0];
  const comparing = scene === 0 && !!look.before;
  const kind = scene === 0 ? 'opening' : scene === 3 ? 'ending' : 'scene';
  const captions = look.steps ? 'step' : 'scene';
  const words = CAPTION_LOOK[draft.captionStyle].text;
  const away =
    scene === 0 && look.arrives !== undefined
      ? Math.pow(1 - Math.min(Math.max(time - look.arrives, 0) / 0.9, 1), 3)
      : 0;
  // how far below its place the app starts
  const arriving = HEIGHT - (comparing ? HALF - BADGE / 2 : phone.top - 10);
  const toggle = () => {
    if (!playing) {
      onScene(0);
      setElapsed(0);
    }
    onPlaying(!playing);
  };
  const clock = (seconds: number) =>
    `0:${String(Math.floor(seconds)).padStart(2, '0')}`;

  return (
    <div className="flex flex-col gap-[14px]">
      {draft.voice && (
        <audio ref={voice} src={draft.voice.path} preload="auto" />
      )}
      <div
        role="img"
        data-frame
        aria-label={t(
          'create_preview_label',
          'Preview of scene {{scene}}: {{text}}',
          {
            scene: scene + 1,
            text: draft.lines[scene],
          }
        )}
        className="relative w-full aspect-[9/16] overflow-hidden rounded-[20px] [container-type:inline-size]"
        style={{ background: comparing ? look.before : look.background }}
      >
        {picturing && picture && (
          <img
            src={picture.path}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
            style={{
              transform: `scale(${
                1 + (PICTURE_ZOOM * time) / OPENING_SECONDS
              })`,
            }}
          />
        )}
        {kind === 'ending' && (
          <div
            className="absolute inset-x-0 flex items-center justify-center"
            style={{ top: px(560), height: px(SIZES.ending.height) }}
          >
            <Words text={draft.lines[3]} look={words} kind="ending" />
          </div>
        )}
        {comparing && (
          <>
            <div
              className="absolute inset-x-0 flex justify-center"
              style={{ top: px(TEXT_TOP) }}
            >
              <Badge />
            </div>
            <div
              className="absolute inset-x-0 bottom-0 flex justify-center"
              style={{
                top: px(HALF),
                background: look.background,
                transform: `translateY(${px(arriving * away)})`,
              }}
            >
              <div style={{ marginTop: px(-BADGE / 2) }}>
                <Badge good />
              </div>
            </div>
          </>
        )}
        <div
          className={clsx(
            'absolute inset-x-0 flex flex-col items-center',
            kind === 'ending' && 'invisible'
          )}
          style={{ top: px(TEXT_TOP + (comparing ? BADGE + 30 : 0)) }}
        >
          <div
            className={clsx(
              'flex shrink-0',
              kind === 'scene' ? 'items-center' : 'items-start'
            )}
            style={{
              minHeight: px(
                comparing ? HALF - TEXT_TOP - 30 : phone.top - TEXT_TOP
              ),
              paddingBottom: px(
                comparing
                  ? 0
                  : kind === 'opening'
                  ? 60
                  : phone.top - TEXT_TOP - SIZES[captions].height
              ),
            }}
          >
            {commenting ? (
              <div className="flex flex-col items-center">
                <div
                  className="relative rounded-full bg-[#242b2e] text-white flex items-end justify-center overflow-hidden"
                  style={{ width: px(BADGE), height: px(BADGE) }}
                >
                  <UserRound
                    className="w-[74%] h-[74%] mb-[10%]"
                    fill="currentColor"
                    aria-hidden
                  />
                </div>
                <div
                  className="flex justify-center bg-white"
                  style={{
                    width: px(900),
                    marginTop: px(-BADGE / 2),
                    paddingTop: px(BADGE / 2 + 30),
                    paddingBottom: px(50),
                    borderRadius: px(48),
                  }}
                >
                  <Words
                    text={draft.lines[0]}
                    look="text-[#242b2e]"
                    kind="comment"
                  />
                </div>
              </div>
            ) : (
              kind !== 'ending' && (
                <Words
                  key={kind}
                  text={draft.lines[scene]}
                  look={words}
                  kind={kind === 'scene' ? captions : kind}
                />
              )
            )}
          </div>
          {look.steps && kind === 'scene' && (
            <div
              className="z-[1]"
              style={{
                marginTop: px(-NUMBER / 2 - 5),
                marginBottom: px(-NUMBER / 2 + 5),
              }}
            >
              <StepNumber number={scene} />
            </div>
          )}
          <div
            className={clsx(
              'shrink-0 box-content overflow-hidden border-[#242b2e] bg-post0-fill-strong',
              picturing && 'invisible'
            )}
            style={{
              width: px(phone.width),
              height: px(phone.height),
              marginTop: px(-10),
              borderWidth: px(10),
              borderRadius: px(recording.height > recording.width ? 49 : 29),
              transform: `translateY(${px(arriving * away)})`,
            }}
          >
            {path && !unplayable && (
              <video
                ref={video}
                key={path}
                src={path}
                muted
                playsInline
                preload="auto"
                tabIndex={-1}
                className="w-full h-full object-fill"
                onLoadedMetadata={({ currentTarget }) => {
                  if (!currentTarget.videoWidth) {
                    setUnplayable(true);
                    return;
                  }
                  setRecording({
                    length: Number.isFinite(currentTarget.duration)
                      ? currentTarget.duration
                      : 10,
                    width: currentTarget.videoWidth,
                    height: currentTarget.videoHeight,
                  });
                  seek(scene, false);
                }}
                onError={() => setUnplayable(true)}
              />
            )}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-[10px]">
        <button
          type="button"
          onClick={toggle}
          aria-label={
            playing
              ? t('create_stop_preview', 'Stop preview')
              : t('create_play_preview', 'Play preview')
          }
          className="shrink-0 w-[44px] h-[44px] rounded-full bg-post0-ink text-white flex items-center justify-center outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-post0-ink focus-visible:ring-offset-2"
        >
          {playing ? (
            <Pause size={18} aria-hidden />
          ) : (
            <Play size={18} aria-hidden className="ms-[2px]" />
          )}
        </button>
        <div className="flex-1 flex gap-[4px]" aria-hidden>
          {starts.map((start, index) => (
            <span
              key={start}
              className={clsx(
                'flex-1 h-[5px] rounded-full',
                index <= scene ? 'bg-post0-accent' : 'bg-post0-hair-strong'
              )}
            />
          ))}
        </div>
        <span className="text-[13px] text-post0-muted tabular-nums">
          {clock(playing ? elapsed : starts[scene])} / {clock(total)}
        </span>
      </div>
      {unplayable && (
        <p className="text-[13px] leading-[1.4] text-post0-muted">
          {t(
            'create_preview_unplayable',
            'This browser cannot play your recording, so the preview is empty. You can still make the video.'
          )}
        </p>
      )}
    </div>
  );
};
