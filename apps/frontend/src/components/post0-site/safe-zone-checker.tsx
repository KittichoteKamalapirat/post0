'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  POST0_SAFE_ZONES,
  POST0_SHARED_SAFE_ZONE,
} from '@post0/frontend/components/post0-site/post0-video-specs';
import {
  Post0DropPrompt,
  Post0DropZone,
} from '@post0/frontend/components/post0-site/post0-drop-zone';

const WIDTH = 1080;
const HEIGHT = 1920;

type Margins = { top: number; bottom: number; left: number; right: number };

type View = {
  id: string;
  name: string;
  margins: Margins;
  covers?: { top: string; bottom: string; right: string };
};

const VIEWS: View[] = [
  { id: 'all', name: 'All three', margins: POST0_SHARED_SAFE_ZONE },
  ...POST0_SAFE_ZONES.map((zone) => ({
    id: zone.id,
    name: zone.name,
    margins: zone,
    covers: zone.covers,
  })),
];

type Media = { url: string; kind: 'image' | 'video'; name: string };

const percent = (value: number, total: number) => `${(value / total) * 100}%`;

// Draws the covered areas and the safe box on a transparent 1080×1920 PNG, to
// use as a guide layer in a video editor.
const downloadTemplate = (view: View) => {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return;
  const { top, bottom, left, right } = view.margins;

  context.fillStyle = 'rgba(220, 38, 38, 0.35)';
  context.fillRect(0, 0, WIDTH, top);
  context.fillRect(0, HEIGHT - bottom, WIDTH, bottom);
  context.fillRect(0, top, left, HEIGHT - top - bottom);
  context.fillRect(WIDTH - right, top, right, HEIGHT - top - bottom);

  context.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  context.lineWidth = 4;
  context.setLineDash([24, 16]);
  context.strokeRect(left, top, WIDTH - left - right, HEIGHT - top - bottom);

  context.setLineDash([]);
  context.fillStyle = 'rgba(255, 255, 255, 0.95)';
  context.font = '600 40px sans-serif';
  context.textAlign = 'center';
  context.fillText(
    `${view.id === 'all' ? 'TikTok, Reels and Shorts' : view.name} safe zone`,
    WIDTH / 2,
    top + 64
  );
  context.font = '32px sans-serif';
  context.fillText(
    `${WIDTH - left - right}×${HEIGHT - top - bottom} px · post0.ai`,
    WIDTH / 2,
    top + 112
  );

  const link = document.createElement('a');
  link.download = `post0-safe-zone-${view.id}-1080x1920.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
};

export const SafeZoneChecker = () => {
  const [viewId, setViewId] = useState('all');
  const [media, setMedia] = useState<Media | null>(null);
  const [error, setError] = useState('');

  const view = VIEWS.find((item) => item.id === viewId) || VIEWS[0];
  const { top, bottom, left, right } = view.margins;

  useEffect(() => {
    return () => {
      if (media) URL.revokeObjectURL(media.url);
    };
  }, [media]);

  const onFile = useCallback((file?: File) => {
    setError('');
    if (!file) return;
    const kind = file.type.startsWith('image/')
      ? 'image'
      : file.type.startsWith('video/') ||
        /\.(mp4|mov|webm|m4v)$/i.test(file.name)
      ? 'video'
      : null;
    if (!kind) {
      setError('Choose an image (a screenshot or frame) or a video file.');
      return;
    }
    setMedia({ url: URL.createObjectURL(file), kind, name: file.name });
  }, []);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={item.id === view.id}
            onClick={() => setViewId(item.id)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${
              item.id === view.id
                ? 'border-[#151515] bg-[#151515] text-white'
                : 'border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]'
            }`}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,320px)_1fr]">
        <Post0DropZone
          accept="image/*,video/*"
          onFile={onFile}
          className="relative mx-auto block aspect-[9/16] w-full max-w-[320px] cursor-pointer overflow-hidden rounded-[16px] border-2 bg-[#2a2723] focus-within:ring-2 focus-within:ring-[#151515] focus-within:ring-offset-2"
          draggingClassName="border-[#151515]"
          idleClassName="border-[#d9d4ca]"
        >
          {media?.kind === 'image' && (
            <img
              src={media.url}
              alt="Your video frame"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          {media?.kind === 'video' && (
            <video
              src={media.url}
              className="absolute inset-0 h-full w-full object-cover"
              autoPlay
              muted
              loop
              playsInline
            />
          )}
          {/* The prompt sits inside the dashed safe box, so it stays in the
              area that is never covered */}
          {!media && (
            <span
              className="absolute flex items-center justify-center p-4"
              style={{
                top: percent(top, HEIGHT),
                bottom: percent(bottom, HEIGHT),
                left: percent(left, WIDTH),
                right: percent(right, WIDTH),
              }}
            >
              <Post0DropPrompt title="Drop a frame or video here" onDark />
            </span>
          )}

          <span
            className="absolute inset-x-0 top-0 bg-[rgba(220,38,38,0.4)]"
            style={{ height: percent(top, HEIGHT) }}
          />
          <span
            className="absolute inset-x-0 bottom-0 bg-[rgba(220,38,38,0.4)]"
            style={{ height: percent(bottom, HEIGHT) }}
          />
          <span
            className="absolute left-0 bg-[rgba(220,38,38,0.4)]"
            style={{
              top: percent(top, HEIGHT),
              bottom: percent(bottom, HEIGHT),
              width: percent(left, WIDTH),
            }}
          />
          <span
            className="absolute right-0 bg-[rgba(220,38,38,0.4)]"
            style={{
              top: percent(top, HEIGHT),
              bottom: percent(bottom, HEIGHT),
              width: percent(right, WIDTH),
            }}
          />
          <span
            className="absolute border-2 border-dashed border-white"
            style={{
              top: percent(top, HEIGHT),
              bottom: percent(bottom, HEIGHT),
              left: percent(left, WIDTH),
              right: percent(right, WIDTH),
            }}
          />
        </Post0DropZone>

        <div>
          <h3 className="text-xl font-semibold text-[#151515]">
            {view.name}: keep text and faces inside the dashed box
          </h3>
          <p className="mt-2 leading-7 text-[#625f58]">
            On a 1080×1920 video that leaves {WIDTH - left - right}×
            {HEIGHT - top - bottom} px in the middle. The red areas are where
            the app’s own buttons and text can sit on top of your video.
          </p>
          <table className="mt-4 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#e5dfd5] text-[#78716c]">
                <th className="py-2 pr-4 font-medium">Edge</th>
                <th className="py-2 pr-4 font-medium">Keep clear</th>
                {view.covers && (
                  <th className="py-2 font-medium">What covers it</th>
                )}
              </tr>
            </thead>
            <tbody className="text-[#3f3b35]">
              <tr className="border-b border-[#efeae1]">
                <td className="py-2 pr-4">Top</td>
                <td className="py-2 pr-4">{top} px</td>
                {view.covers && <td className="py-2">{view.covers.top}</td>}
              </tr>
              <tr className="border-b border-[#efeae1]">
                <td className="py-2 pr-4">Bottom</td>
                <td className="py-2 pr-4">{bottom} px</td>
                {view.covers && <td className="py-2">{view.covers.bottom}</td>}
              </tr>
              <tr className="border-b border-[#efeae1]">
                <td className="py-2 pr-4">Right</td>
                <td className="py-2 pr-4">{right} px</td>
                {view.covers && <td className="py-2">{view.covers.right}</td>}
              </tr>
              <tr>
                <td className="py-2 pr-4">Left</td>
                <td className="py-2 pr-4">{left} px</td>
                {view.covers && <td className="py-2">Edge of the screen</td>}
              </tr>
            </tbody>
          </table>
          <button
            type="button"
            onClick={() => downloadTemplate(view)}
            className="mt-6 inline-flex min-h-[46px] items-center rounded-full bg-post0-ink px-6 py-2 text-center text-sm font-semibold text-white hover:opacity-90"
          >
            Download {view.name === 'All three' ? 'shared' : view.name} overlay
            (PNG, 1080×1920)
          </button>
          <p className="mt-3 text-sm text-[#78716c]">
            A transparent guide layer for CapCut, Premiere, Final Cut or Canva.
            Hide it before you export.
          </p>
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-[6px] bg-[#fbebeb] p-4 text-[#7f1d1d]"
            >
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
