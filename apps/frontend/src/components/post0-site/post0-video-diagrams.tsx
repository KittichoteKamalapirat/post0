import {
  POST0_SAFE_ZONES,
  POST0_SHARED_SAFE_ZONE,
  POST0_VIDEO_SPECS,
  type Post0PlatformId,
} from '@post0/frontend/components/post0-site/post0-video-specs';

// Diagrams drawn from the spec data, for pages whose answer is a size or a
// length. Every number comes from post0-video-specs.ts.

const FRAME = { width: 1080, height: 1920 };
// The frame is drawn at 1/8 scale inside a viewBox with room for labels.
const SCALE = 1 / 8;
const PAD = { left: 64, top: 40, right: 24, bottom: 24 };

const minutes = (seconds: number) =>
  seconds % 60 ? `${seconds} sec` : `${seconds / 60} min`;

// A 1080×1920 frame with its pixel size. With `safeZone`, the edges the app
// covers are shaded and the clear area is outlined.
const Post0FrameDiagram = ({
  safeZone,
}: {
  safeZone?: Post0PlatformId | 'all';
}) => {
  const zone =
    safeZone === 'all'
      ? POST0_SHARED_SAFE_ZONE
      : POST0_SAFE_ZONES.find((item) => item.id === safeZone);
  const w = FRAME.width * SCALE;
  const h = FRAME.height * SCALE;
  const x = PAD.left;
  const y = PAD.top;
  const clear = zone && {
    x: x + zone.left * SCALE,
    y: y + zone.top * SCALE,
    w: (FRAME.width - zone.left - zone.right) * SCALE,
    h: (FRAME.height - zone.top - zone.bottom) * SCALE,
  };

  return (
    <svg
      viewBox={`0 0 ${x + w + PAD.right} ${y + h + PAD.bottom}`}
      className="mx-auto block h-auto w-full max-w-[220px]"
      role="img"
      aria-label={
        zone
          ? `A 1080 by 1920 pixel frame. Keep text ${zone.top} px from the top, ${zone.bottom} px from the bottom, ${zone.left} px from the left and ${zone.right} px from the right.`
          : 'A 1080 by 1920 pixel vertical frame, 9:16'
      }
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        fill="#ffffff"
        stroke="#151515"
        strokeWidth={2}
      />
      {clear && (
        <>
          <path
            fillRule="evenodd"
            fill="#e8dfd2"
            d={`M${x} ${y}h${w}v${h}h${-w}z M${clear.x} ${clear.y}v${clear.h}h${
              clear.w
            }v${-clear.h}z`}
          />
          <rect
            x={clear.x}
            y={clear.y}
            width={clear.w}
            height={clear.h}
            fill="none"
            stroke="#151515"
            strokeDasharray="4 3"
          />
          <text
            x={x + w / 2}
            y={y + (zone.top * SCALE) / 2 + 4}
            textAnchor="middle"
            fontSize={11}
            fill="#625f58"
          >
            {zone.top} px
          </text>
          <text
            x={x + w / 2}
            y={y + h - (zone.bottom * SCALE) / 2 + 4}
            textAnchor="middle"
            fontSize={11}
            fill="#625f58"
          >
            {zone.bottom} px
          </text>
        </>
      )}
      <text
        x={x + w / 2}
        y={y + h / 2}
        textAnchor="middle"
        fontSize={18}
        fontWeight={700}
        fill="#151515"
      >
        9:16
      </text>
      {/* Width, above the frame. */}
      <path d={`M${x} ${y - 16}h${w}`} stroke="#625f58" />
      <path d={`M${x} ${y - 21}v10M${x + w} ${y - 21}v10`} stroke="#625f58" />
      <text
        x={x + w / 2}
        y={y - 24}
        textAnchor="middle"
        fontSize={12}
        fill="#151515"
      >
        1080 px
      </text>
      {/* Height, left of the frame. */}
      <path d={`M${x - 16} ${y}v${h}`} stroke="#625f58" />
      <path d={`M${x - 21} ${y}h10M${x - 21} ${y + h}h10`} stroke="#625f58" />
      <text
        x={x - 24}
        y={y + h / 2}
        textAnchor="middle"
        fontSize={12}
        fill="#151515"
        transform={`rotate(-90 ${x - 24} ${y + h / 2})`}
      >
        1920 px
      </text>
    </svg>
  );
};

// Longest upload through each platform's API, as bars on one scale.
const Post0LengthDiagram = ({ highlight }: { highlight?: Post0PlatformId }) => {
  const longest = Math.max(...POST0_VIDEO_SPECS.map((spec) => spec.maxSeconds));
  return (
    <div className="grid gap-4">
      {POST0_VIDEO_SPECS.map((spec) => {
        const strong = !highlight || highlight === spec.id;
        return (
          <div key={spec.id}>
            <div className="flex items-baseline justify-between text-sm">
              <span className={strong ? 'font-semibold' : 'text-[#625f58]'}>
                {spec.name}
              </span>
              <span className={strong ? 'font-semibold' : 'text-[#625f58]'}>
                {spec.minSeconds ? `${minutes(spec.minSeconds)} to ` : 'Up to '}
                {minutes(spec.maxSeconds)}
              </span>
            </div>
            <div className="mt-2 h-3 rounded-full bg-[#e8dfd2]">
              <div
                className={`h-3 rounded-full ${
                  strong ? 'bg-[#151515]' : 'bg-[#a8a29e]'
                }`}
                style={{ width: `${(spec.maxSeconds / longest) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export type Post0VideoDiagram =
  | { kind: 'size'; safeZone?: Post0PlatformId | 'all' }
  | { kind: 'length'; highlight?: Post0PlatformId };

const POST0_PAGE_DIAGRAM: Record<string, Post0VideoDiagram> = {
  '/blog/tiktok-video-size': { kind: 'size' },
  '/blog/instagram-reels-size': { kind: 'size' },
  '/blog/youtube-shorts-size-aspect-ratio': { kind: 'size' },
  '/blog/safe-zones-tiktok-reels-shorts': { kind: 'size', safeZone: 'all' },
  '/blog/how-long-can-a-tiktok-video-be': {
    kind: 'length',
    highlight: 'tiktok',
  },
  '/blog/how-long-can-instagram-reels-be': {
    kind: 'length',
    highlight: 'reels',
  },
  '/blog/how-long-can-youtube-shorts-be': {
    kind: 'length',
    highlight: 'shorts',
  },
  '/blog/instagram-reels-vs-tiktok': { kind: 'length' },
  '/blog/youtube-shorts-vs-tiktok': { kind: 'length' },
  '/guides/tiktok-reels-shorts-video-specs': { kind: 'length' },
};

export const post0PageDiagram = (path: string) => POST0_PAGE_DIAGRAM[path];

const captions = {
  size: 'Post 1080 × 1920 pixels (9:16) and it fits TikTok, Reels and Shorts.',
  safe: 'Shaded edges are covered by buttons and captions in at least one app. Keep text and faces inside the dashed box.',
  length:
    'Longest video each app accepts when posted through its API. TikTok lets some accounts post up to 10 minutes.',
};

export const Post0VideoDiagramFigure = ({
  diagram,
}: {
  diagram: Post0VideoDiagram;
}) => (
  <figure className="mt-8 rounded-[14px] border border-[#e5dfd5] bg-white p-6">
    {diagram.kind === 'size' ? (
      <Post0FrameDiagram safeZone={diagram.safeZone} />
    ) : (
      <Post0LengthDiagram highlight={diagram.highlight} />
    )}
    <figcaption className="mt-5 text-sm leading-6 text-[#625f58]">
      {diagram.kind === 'length'
        ? captions.length
        : diagram.safeZone
        ? captions.safe
        : captions.size}
    </figcaption>
  </figure>
);
