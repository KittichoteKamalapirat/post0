'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Post0DropPrompt,
  Post0DropZone,
} from '@post0/frontend/components/post0-site/post0-drop-zone';

// The Instagram grid maker and carousel splitter: one picture cut into
// 1080 px wide JPEG tiles in the browser. Nothing is uploaded.

// Posts are 4:5 (1080×1350), but the profile grid shows each one as a 3:4
// rectangle, cutting about 34 px from each side. Grid tiles overlap by that
// much, so the picture lines up on the profile and each post still looks
// whole when opened.
const TILE_WIDTH = 1080;
const POST_HEIGHT = 1350;
const GRID_VISIBLE_WIDTH = Math.round((POST_HEIGHT * 3) / 4);

const CAROUSEL_SHAPES = [
  { id: 'portrait', label: 'Portrait 4:5', height: 1350 },
  { id: 'square', label: 'Square 1:1', height: 1080 },
  { id: 'tall', label: 'Tall 3:4', height: 1440 },
];

type Tile = { url: string; name: string; label: string; height: number };

type Layout = {
  width: number;
  height: number;
  tiles: {
    x: number;
    y: number;
    height: number;
    label: string;
    order: number;
  }[];
};

const gridLayout = (rows: number): Layout => {
  const columns = 3;
  const total = rows * columns;
  return {
    width: (columns - 1) * GRID_VISIBLE_WIDTH + TILE_WIDTH,
    height: rows * POST_HEIGHT,
    tiles: Array.from({ length: total }, (_, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      // The newest post sits top left, so the bottom right tile goes first.
      const order = total - index;
      return {
        x: column * GRID_VISIBLE_WIDTH,
        y: row * POST_HEIGHT,
        height: POST_HEIGHT,
        order,
        label: `Post ${order} of ${total}`,
      };
    }),
  };
};

const carouselLayout = (slides: number, height: number): Layout => ({
  width: slides * TILE_WIDTH,
  height,
  tiles: Array.from({ length: slides }, (_, index) => ({
    x: index * TILE_WIDTH,
    y: 0,
    height,
    order: index + 1,
    label: `Slide ${index + 1} of ${slides}`,
  })),
});

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });

// Scales the picture to cover the whole layout (cropping the overflow from
// the middle), then draws each tile on its own canvas.
const cutTiles = async (
  image: HTMLImageElement,
  layout: Layout,
  prefix: string
): Promise<Tile[]> => {
  const scale = Math.max(
    layout.width / image.naturalWidth,
    layout.height / image.naturalHeight
  );
  const offsetX = (image.naturalWidth - layout.width / scale) / 2;
  const offsetY = (image.naturalHeight - layout.height / scale) / 2;
  const total = layout.tiles.length;
  const digits = String(total).length;

  const tiles = await Promise.all(
    layout.tiles.map(async (tile) => {
      const canvas = document.createElement('canvas');
      canvas.width = TILE_WIDTH;
      canvas.height = tile.height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      context.imageSmoothingQuality = 'high';
      context.drawImage(
        image,
        offsetX + tile.x / scale,
        offsetY + tile.y / scale,
        TILE_WIDTH / scale,
        tile.height / scale,
        0,
        0,
        TILE_WIDTH,
        tile.height
      );
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) return null;
      return {
        url: URL.createObjectURL(blob),
        name: `${prefix}-${String(tile.order).padStart(
          digits,
          '0'
        )}-of-${total}.jpg`,
        label: tile.label,
        height: tile.height,
      };
    })
  );
  return tiles.filter((tile): tile is Tile => !!tile);
};

const download = (tile: Tile) => {
  const link = document.createElement('a');
  link.href = tile.url;
  link.download = tile.name;
  link.click();
};

// Browsers drop downloads started in the same instant, so space them out.
const downloadAll = (tiles: Tile[]) => {
  tiles.forEach((tile, index) => {
    setTimeout(() => download(tile), index * 300);
  });
};

export const usePicture = () => {
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState('');
  // Only the newest pick may show, if two images load out of order.
  const latestPick = useRef(0);

  const onFile = useCallback(async (file?: File) => {
    setError('');
    if (!file) return;
    const pick = ++latestPick.current;
    setPicture(null);
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file (JPG, PNG, WebP or HEIC saved as JPG).');
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await loadImage(url);
      if (pick === latestPick.current) setPicture(image);
    } catch {
      if (pick === latestPick.current)
        setError(
          'This image could not be opened. Try saving it as a JPG or PNG.'
        );
    } finally {
      URL.revokeObjectURL(url);
    }
  }, []);

  return { picture, error, onFile };
};

const useTiles = (
  picture: HTMLImageElement | null,
  layout: Layout,
  prefix: string
) => {
  const [tiles, setTiles] = useState<Tile[]>([]);

  useEffect(() => {
    // The old tiles' links are revoked below, so never show them again.
    setTiles([]);
    if (!picture) return;
    let cancelled = false;
    let made: Tile[] = [];
    cutTiles(picture, layout, prefix)
      .then((result) => {
        made = result;
        if (cancelled) {
          result.forEach((tile) => URL.revokeObjectURL(tile.url));
          return;
        }
        setTiles(result);
      })
      .catch(() => {
        // An out-of-memory canvas leaves no tiles; the prompt stays.
      });
    return () => {
      cancelled = true;
      made.forEach((tile) => URL.revokeObjectURL(tile.url));
    };
  }, [picture, layout, prefix]);

  return tiles;
};

export const Choice = ({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {options.map((option) => (
      <button
        key={option.id}
        type="button"
        aria-pressed={option.id === value}
        onClick={() => onChange(option.id)}
        className={`rounded-full border px-4 py-2 text-sm font-semibold ${
          option.id === value
            ? 'border-[#151515] bg-[#151515] text-white'
            : 'border-[#d9d4ca] bg-white text-[#151515] hover:border-[#151515]'
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
);

export const PictureDrop = ({
  onFile,
  picture,
}: {
  onFile: (file?: File) => void;
  picture: HTMLImageElement | null;
}) => (
  <Post0DropZone
    accept="image/*"
    onFile={onFile}
    className="flex min-h-[160px] w-full cursor-pointer items-center justify-center rounded-[12px] border-2 border-dashed bg-white p-6 focus-within:ring-2 focus-within:ring-[#151515] focus-within:ring-offset-2"
    draggingClassName="border-[#151515]"
    idleClassName="border-[#d9d4ca]"
  >
    <Post0DropPrompt
      title={picture ? 'Drop another picture' : 'Drop a picture here'}
      hint="Stays in your browser. Nothing is uploaded."
    />
  </Post0DropZone>
);

const TileActions = ({ tiles }: { tiles: Tile[] }) => (
  <button
    type="button"
    onClick={() => downloadAll(tiles)}
    className="mt-6 inline-flex min-h-[46px] items-center rounded-full bg-post0-ink px-6 py-2 text-sm font-semibold text-white hover:opacity-90"
  >
    Download all {tiles.length} images
  </button>
);

export const ErrorNote = ({ error }: { error: string }) =>
  error ? (
    <p
      role="alert"
      className="mt-4 rounded-[6px] bg-[#fbebeb] p-4 text-[#7f1d1d]"
    >
      {error}
    </p>
  ) : null;

const GRID_ROWS = [1, 2, 3, 4].map((rows) => ({
  id: String(rows),
  label: `3 × ${rows} (${rows * 3} posts)`,
}));

export const InstagramGridMaker = () => {
  const { picture, error, onFile } = usePicture();
  const [rows, setRows] = useState('3');
  const layout = useMemo(() => gridLayout(Number(rows)), [rows]);
  const tiles = useTiles(picture, layout, 'post0-grid');
  // Tiles are in profile order (top left first); files download in posting
  // order, which their numbered names sort into.
  const postingOrder = [...tiles].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <PictureDrop onFile={onFile} picture={picture} />
      <ErrorNote error={error} />
      <div className="mt-6">
        <Choice
          label="Grid size"
          options={GRID_ROWS}
          value={rows}
          onChange={setRows}
        />
      </div>
      {tiles.length > 0 && (
        <>
          <p className="mt-6 text-sm text-[#625f58]">
            How it will look on your profile. Click a tile to download it.
          </p>
          <div className="mt-3 grid max-w-[420px] grid-cols-3 gap-[2px] bg-white">
            {tiles.map((tile) => (
              <button
                key={tile.name}
                type="button"
                onClick={() => download(tile)}
                className="group relative aspect-[3/4] overflow-hidden"
                aria-label={`Download ${tile.label.toLowerCase()}`}
                title={`Download ${tile.label.toLowerCase()}`}
              >
                <img
                  src={tile.url}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute left-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white"
                >
                  {tile.label.replace(/ of \d+$/, '').replace('Post ', '#')}
                </span>
              </button>
            ))}
          </div>
          <TileActions tiles={postingOrder} />
          <p className="mt-3 text-sm text-[#78716c]">
            Files are numbered in posting order: post #1 first and the top-left
            tile last.
          </p>
        </>
      )}
    </div>
  );
};

const SLIDE_COUNTS = [2, 3, 4, 5, 6, 8, 10].map((count) => ({
  id: String(count),
  label: `${count} slides`,
}));

export const InstagramCarouselSplitter = () => {
  const { picture, error, onFile } = usePicture();
  const [slides, setSlides] = useState('3');
  const [shapeId, setShapeId] = useState('portrait');
  const shape =
    CAROUSEL_SHAPES.find((item) => item.id === shapeId) || CAROUSEL_SHAPES[0];
  const layout = useMemo(
    () => carouselLayout(Number(slides), shape.height),
    [slides, shape.height]
  );
  const tiles = useTiles(picture, layout, 'post0-carousel');

  return (
    <div>
      <PictureDrop onFile={onFile} picture={picture} />
      <ErrorNote error={error} />
      <div className="mt-6 grid gap-3">
        <Choice
          label="Number of slides"
          options={SLIDE_COUNTS}
          value={slides}
          onChange={setSlides}
        />
        <Choice
          label="Slide shape"
          options={CAROUSEL_SHAPES}
          value={shapeId}
          onChange={setShapeId}
        />
      </div>
      {tiles.length > 0 && (
        <>
          <p className="mt-6 text-sm text-[#625f58]">
            Swipe order, left to right. Click a slide to download it.
          </p>
          <div className="mt-3 flex gap-[2px] overflow-x-auto pb-2">
            {tiles.map((tile) => (
              <button
                key={tile.name}
                type="button"
                onClick={() => download(tile)}
                className="relative w-[140px] shrink-0"
                style={{ aspectRatio: `${TILE_WIDTH} / ${tile.height}` }}
                aria-label={`Download ${tile.label.toLowerCase()}`}
                title={`Download ${tile.label.toLowerCase()}`}
              >
                <img
                  src={tile.url}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute left-1 top-1 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white"
                >
                  {tile.label.replace(/ of \d+$/, '').replace('Slide ', '')}
                </span>
              </button>
            ))}
          </div>
          <TileActions tiles={tiles} />
          <p className="mt-3 text-sm text-[#78716c]">
            Each slide is {TILE_WIDTH}×{shape.height} px. Add them to one
            carousel post in this order.
          </p>
        </>
      )}
    </div>
  );
};
