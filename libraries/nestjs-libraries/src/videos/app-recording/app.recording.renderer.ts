/// <reference lib="es2022.intl" />
import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { join } from 'path';
import { promisify } from 'util';
import sharp, { OverlayOptions, ResizeOptions } from 'sharp';
import {
  CaptionStyle,
  COVER_SECONDS,
  ENDING_SECONDS,
  FORMAT_LOOKS,
  LIST_COLUMNS,
  LIST_ROWS,
  LIST_THINGS,
  OPENING_SECONDS,
  recordingHalves,
  VideoFormat,
  VideoListDto,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';

const run = promisify(execFile);

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
const INK = '#242b2e';
const FONT =
  "Inter, 'Noto Sans', 'Noto Sans Thai', 'Noto Sans CJK SC', sans-serif";

// TikTok and Instagram draw their own buttons over the top 150 and the right
// 60 to 120 pixels, so the words stay clear of both
const TEXT_WIDTH = 860;
const TEXT_TOP = 190;
const SCREEN = { top: 540, width: 900, height: 1300 };

// An opening that compares: a cross over the words of the old way, and the app
// covering everything under HALF with a tick on the edge
const BADGE = 110;
const HALF = 960;
const COMPARED_TOP = HALF + BADGE;

// The comment of a viewer: a white card, with the face on its upper edge
const COMMENT = { width: 900, wordsWidth: 760, under: 50 };

// how much closer the picture of an opening comes
const PICTURE_ZOOM = 0.1;

const STYLES: Record<CaptionStyle, { fill: string; box?: string }> = {
  box: { fill: '#ffffff', box: '#111111' },
  yellow: { fill: '#ffe14a', box: '#111111' },
  shadow: { fill: '#ffffff' },
};

// Instagram refuses a carousel that is taller than 4:5, TikTok shows any shape
const SLIDE_HEIGHT = 1350;
const SLIDE_EDGE = 90;
const NUMBER = 104;
// a picture starts here, and a tall one runs off the bottom of the slide
const PICTURE = { top: 590, width: 900, minWidth: 480, height: 690 };
// more than a phone or a camera makes
const MAX_PIXELS = 60_000_000;
const PICTURE_TYPES = ['jpeg', 'png', 'webp'];

// A ranking: the buttons of TikTok lie over the right edge. The list grows into
// the place of the line under it when there is none
const LIST = {
  left: 40,
  top: 236,
  bottom: 1160,
  tall: 1300,
  row: 110,
  cell: 210,
};
const LIST_COLORS = ['#ff7a66', '#ffce54', '#8ec5f4'];
const LIST_ENDING = { top: 1188, height: 112, width: 950 };
const THING = { picture: 200, name: 74 };
// the pictures under the hook: these places of the list
const HOOK_THINGS = [0, 5, 10, 3];
const HOOK_PICTURE = { top: 640, size: 300, gap: 36 };
// the picture that holds everything in a list, as the browser reads it
const SHEET_CELL = 320;
const SHEET_PADDING = 12;
// how far from the colour of the paper still counts as paper
const PAPER = 14;
// the grid the AI is asked to draw
const DRAWN = { columns: 3, rows: 4 };

// 4K fits, anything larger needs more memory than the worker has
const MAX_SIDE = 4096;

// ffmpeg starts threads for every core in every input, filter and output. On a server
// with many cores that is more than its container may start
const THREADS = ['-threads', '2'];

// The file itself can't be used, the message is what the customer reads
export class UnreadableRecording extends Error {
  constructor(reason = 'We could not read this recording. Try another one.') {
    super(`${reason} Your credits were given back.`);
  }
}

// ffmpeg looked at the file and gave up. Without an exit code it never started
// or was killed, which says nothing about the file
const refusedFile = (err: any) => typeof err?.code === 'number' && !err.killed;

const escape = (text: string) =>
  text
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export type RenderJob = {
  directory: string;
  lines: string[];
  format: VideoFormat;
  captionStyle: CaptionStyle;
  list?: VideoListDto;
};

type Box = { left: number; top: number; width: number; height: number };

@Injectable()
export class AppRecordingRenderer {
  // These programs read a file from a stranger, so they get no secrets
  private run(program: string, args: string[], minutes: number) {
    return run(program, args, {
      timeout: minutes * 60 * 1000,
      killSignal: 'SIGKILL',
      maxBuffer: 4 * 1024 * 1024,
      env: { PATH: process.env.PATH } as NodeJS.ProcessEnv,
    });
  }

  private ffmpeg(args: string[], minutes = 1) {
    return this.run(
      'ffmpeg',
      [
        ...['-hide_banner', '-loglevel', 'error', '-y'],
        ...['-filter_threads', '2', '-filter_complex_threads', '2', ...args],
      ],
      minutes
    );
  }

  // The file comes from the customer: only the mp4 and mov reader may open it,
  // and nothing it names inside is followed
  private source(file: string) {
    return [
      ...THREADS,
      ...['-protocol_whitelist', 'file', '-f', 'mov', '-i', file],
    ];
  }

  private async duration(file: string) {
    const { stdout } = await this.run(
      'ffprobe',
      [
        ...['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov'],
        ...['-select_streams', 'v:0', '-show_entries'],
        ...['stream=width,height,duration:format=duration', '-of', 'json'],
        file,
      ],
      1
    ).catch((err) => {
      console.error('Could not read a recording:', err);
      throw refusedFile(err) ? new UnreadableRecording() : err;
    });
    const { streams, format } = JSON.parse(stdout);
    const stream = streams?.[0];
    const seconds = Number(stream?.duration || format?.duration);
    if (!stream || !(seconds > 0.2)) {
      throw new UnreadableRecording();
    }
    if (Math.max(stream.width, stream.height) > MAX_SIDE) {
      throw new UnreadableRecording(
        'This recording is larger than 4K. Export it smaller and try again.'
      );
    }
    return seconds;
  }

  private async still(file: string, at: number, output: string) {
    try {
      await this.ffmpeg([
        ...['-ss', String(at), ...this.source(file)],
        ...THREADS,
        ...['-frames:v', '1', '-update', '1', output],
      ]);
    } catch (err) {
      console.error('Could not read a frame of a recording:', err);
      throw refusedFile(err) ? new UnreadableRecording() : err;
    }
    // no frame at that moment leaves no file behind, and no error either
    return sharp(output)
      .png({ compressionLevel: 1 })
      .toBuffer()
      .catch(() => {
        throw new UnreadableRecording();
      });
  }

  private async textWidth(text: string, size: number) {
    const { info } = await sharp({
      text: {
        text: escape(text),
        font: `${FONT.replace(/'/g, '').replace(
          ', sans-serif',
          ''
        )} 800 ${size}`,
        dpi: 72,
        rgba: true,
      },
    })
      .png({ compressionLevel: 0 })
      .toBuffer({ resolveWithObject: true });
    return info.width;
  }

  // Thai, Japanese and Chinese have no spaces, so the words come from the
  // segmenter
  private async wrap(text: string, size: number, maxWidth: number) {
    const words = [
      ...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(
        text.replace(/\s+/g, ' ').trim()
      ),
    ].reduce((all, { segment, isWordLike }) => {
      // punctuation stays with the word before it
      if (
        !all.length ||
        (isWordLike && !/['’\-@#$(]$/.test(all[all.length - 1]))
      ) {
        return [...all, segment];
      }
      return [...all.slice(0, -1), all[all.length - 1] + segment];
    }, [] as string[]);

    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      if (
        line &&
        (await this.textWidth((line + word).trim(), size)) > maxWidth
      ) {
        lines.push(line.trim());
        line = '';
      }
      line += word;
    }
    lines.push(line.trim());

    const widths = await Promise.all(lines.map((p) => this.textWidth(p, size)));
    return { lines, widths, fits: Math.max(...widths) <= maxWidth };
  }

  // The words of one scene as svg, centred, in the largest size that fits
  private async words(
    text: string,
    style: { fill: string; box?: string; flat?: boolean },
    area: {
      top: number;
      height: number;
      width: number;
      middle?: boolean;
      center?: number;
    },
    sizes: number[]
  ) {
    let size!: number;
    let wrapped!: Awaited<ReturnType<AppRecordingRenderer['wrap']>>;
    for (size of sizes) {
      wrapped = await this.wrap(text, size, area.width);
      if (wrapped.fits && wrapped.lines.length * size * 1.36 <= area.height) {
        break;
      }
    }

    const { lines, widths } = wrapped;
    const center = area.center ?? WIDTH / 2;
    const row = size * (style.box || style.flat ? 1.36 : 1.2);
    const top = area.middle
      ? area.top + (area.height - lines.length * row) / 2
      : area.top;
    const padding = size * 0.36;
    const body = lines
      .map((line, index) => {
        const width = Math.min(widths[index], area.width) + padding * 2;
        const y = top + index * row;
        const box = style.box
          ? `<rect x="${
              center - width / 2
            }" y="${y}" width="${width}" height="${row + 1}" rx="${
              size * 0.22
            }" fill="${style.box}"/>`
          : '';
        // a word longer than the screen is squeezed instead of cut
        const squeeze =
          widths[index] > area.width
            ? ` textLength="${area.width}" lengthAdjust="spacingAndGlyphs"`
            : '';
        return `${box}<text x="${center}" y="${
          y + row / 2 + size * 0.36
        }" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${size}" fill="${
          style.fill
        }"${
          style.box || style.flat ? '' : ' filter="url(#shadow)"'
        }${squeeze}>${escape(line)}</text>`;
      })
      .join('');
    return { body, bottom: top + lines.length * row };
  }

  private svg(body: string, canvas = HEIGHT) {
    return Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${canvas}"><defs><filter id="shadow" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="7" flood-color="#000" flood-opacity=".75"/></filter></defs>${body}</svg>`
    );
  }

  private number(value: number, top: number) {
    return `<circle cx="${WIDTH / 2}" cy="${top + NUMBER / 2}" r="${
      NUMBER / 2
    }" fill="${INK}"/><text x="${WIDTH / 2}" y="${
      top + NUMBER / 2 + 22
    }" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="62" fill="#fff">${value}</text>`;
  }

  // everything of the comment but its words, which end at "bottom"
  private comment(bottom: number) {
    const top = TEXT_TOP + BADGE / 2;
    return `<rect x="${(WIDTH - COMMENT.width) / 2}" y="${top}" width="${
      COMMENT.width
    }" height="${
      bottom + COMMENT.under - top
    }" rx="48" fill="#fff"/><g transform="translate(${
      WIDTH / 2
    } ${top})"><circle r="${
      BADGE / 2
    }" fill="${INK}"/><circle cy="-13" r="17" fill="#fff"/><path d="M-30 32a30 26 0 0 1 60 0z" fill="#fff"/></g>`;
  }

  private badge(top: number, color: string, mark: string) {
    return `<g transform="translate(${WIDTH / 2} ${
      top + BADGE / 2
    })" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><circle r="${
      BADGE / 2
    }" fill="${color}" stroke="none"/><path d="${mark}"/></g>`;
  }

  private fit(width: number, height: number, top: number): Box {
    const scale = Math.min(SCREEN.width / width, SCREEN.height / height);
    // the encoder needs even sizes
    const even = (value: number) => 2 * Math.round(value / 2);
    const box = { width: even(width * scale), height: even(height * scale) };
    return {
      ...box,
      left: even((WIDTH - box.width) / 2),
      // a sideways recording sits in the middle of the space under the words
      top: even(top + Math.max(0, SCREEN.height - box.height) * 0.35),
    };
  }

  private screen(still: Buffer, box: Box, radius: number) {
    return sharp(still)
      .resize(box.width, box.height, { fit: 'fill' })
      .composite([
        {
          input: Buffer.from(
            `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}"><rect width="${box.width}" height="${box.height}" rx="${radius}" fill="#fff"/></svg>`
          ),
          blend: 'dest-in',
        },
      ])
      .png({ compressionLevel: 1 })
      .toBuffer();
  }

  private readPicture(
    file: string,
    width: number,
    height: number,
    options: ResizeOptions
  ) {
    return sharp(file, { limitInputPixels: MAX_PIXELS })
      .metadata()
      .then(({ format }) => {
        if (!PICTURE_TYPES.includes(format!)) {
          throw new Error(`Not a picture: ${format}`);
        }
        return (
          sharp(file, { limitInputPixels: MAX_PIXELS })
            // a phone stores which way is up next to the picture
            .rotate()
            .resize(width, height, options)
            .png({ compressionLevel: 1 })
            .toBuffer({ resolveWithObject: true })
        );
      })
      .catch((err) => {
        console.error('Could not read a picture:', err);
        throw new UnreadableRecording(
          'We could not read one of your pictures. Try another one.'
        );
      });
  }

  private async picture(file: string) {
    const { data, info } = await this.readPicture(file, 1600, 3200, {
      fit: 'inside',
      withoutEnlargement: true,
    });
    const ratio = info.width / info.height;
    const width = Math.round(
      Math.min(
        PICTURE.width,
        Math.max(PICTURE.minWidth, PICTURE.height * ratio)
      )
    );
    const height = Math.round(width / ratio);
    const box = {
      width,
      height,
      left: Math.round((WIDTH - width) / 2),
      top: Math.round(
        PICTURE.top + Math.max(0, PICTURE.height - height) * 0.35
      ),
    };
    return {
      box,
      // nothing under the edge of the slide is needed
      image: await sharp(await this.screen(data, box, 40))
        .extract({
          left: 0,
          top: 0,
          width,
          height: Math.min(height, SLIDE_HEIGHT - box.top),
        })
        .png({ compressionLevel: 1 })
        .toBuffer(),
    };
  }

  // The AI draws the things of a list in a grid that is never quite straight.
  // Finds each one, and puts it in the middle of its own white square
  async tidySheet(drawn: Buffer) {
    const { data, info } = await sharp(drawn, { limitInputPixels: MAX_PIXELS })
      .flatten({ background: '#fff' })
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    // the middle one of the colours along the edge
    const edge = Array.from({ length: width }, (_value, x) => [
      x,
      (height - 1) * width + x,
    ]).flat();
    const paper = [0, 1, 2].map(
      (i) =>
        edge.map((at) => data[at * channels + i]).sort((a, b) => a - b)[width]
    );
    if (Math.min(...paper) < 200) {
      throw new Error('The things were not drawn on white');
    }
    const ink = new Uint8Array(width * height);
    for (let at = 0; at < ink.length; at++) {
      ink[at] = Number(
        paper.some((p, i) => Math.abs(p - data[at * channels + i]) > PAPER)
      );
    }
    // how much is drawn in each column or row of a part
    const sums = (box: Box, across: boolean) => {
      const all = new Array<number>(across ? box.width : box.height).fill(0);
      for (let y = 0; y < box.height; y++) {
        for (let x = 0; x < box.width; x++) {
          all[across ? x : y] += ink[(box.top + y) * width + box.left + x];
        }
      }
      return all;
    };
    // cuts where the least is drawn, close to where the cut should be
    const cuts = (drawnIn: number[], parts: number) => {
      const size = drawnIn.length / parts;
      const inner = Array.from({ length: parts - 1 }, (_value, index) => {
        const middle = Math.round(size * (index + 1));
        const reach = Math.floor(size * 0.3);
        let best = middle;
        for (let step = 1; step <= reach; step++) {
          for (const at of [middle - step, middle + step]) {
            if (drawnIn[at] < drawnIn[best]) {
              best = at;
            }
          }
        }
        return best;
      });
      return [0, ...inner, drawnIn.length];
    };

    const whole = { left: 0, top: 0, width, height };
    const rows = cuts(sums(whole, false), DRAWN.rows);
    const cells = rows.slice(0, -1).flatMap((top, row) => {
      const part = { ...whole, top, height: rows[row + 1] - top };
      const columns = cuts(sums(part, true), DRAWN.columns);
      return columns.slice(0, -1).map((left, column) => ({
        ...part,
        left,
        width: columns[column + 1] - left,
      }));
    });

    const boxes = cells.map((cell) => {
      const [x, y] = [true, false].map((across) => {
        const all = sums(cell, across);
        // a few loose dots are not the thing
        const seen = (value: number) => value > 2;
        return [
          all.findIndex(seen),
          all.length - 1 - [...all].reverse().findIndex(seen),
        ];
      });
      const box = {
        left: cell.left + x[0],
        top: cell.top + y[0],
        width: x[1] - x[0] + 1,
        height: y[1] - y[0] + 1,
      };
      return x[0] < 0 || y[0] < 0 || box.width * box.height < 900
        ? undefined
        : box;
    });
    // one can be too pale to find, more of them are missing
    if (boxes.filter((box) => !box).length > 1) {
      throw new Error('Not everything in the list was drawn');
    }

    const things = await Promise.all(
      boxes.map(async (box, index) => {
        const { data: input, info: size } = await sharp(data, {
          raw: { width, height, channels },
        })
          .extract(box || cells[index])
          // all that counts as paper becomes the white of the list
          .linear(
            paper.map((p) => 255 / (p - PAPER)),
            [0, 0, 0]
          )
          .resize(
            SHEET_CELL - SHEET_PADDING * 2,
            SHEET_CELL - SHEET_PADDING * 2,
            { fit: 'inside' }
          )
          .png({ compressionLevel: 1 })
          .toBuffer({ resolveWithObject: true });
        const middle = (place: number, used: number) =>
          place * SHEET_CELL + Math.round((SHEET_CELL - used) / 2);
        return {
          input,
          left: middle(index % LIST_COLUMNS, size.width),
          top: middle(Math.floor(index / LIST_COLUMNS), size.height),
        };
      })
    );

    return sharp({
      create: {
        width: SHEET_CELL * LIST_COLUMNS,
        height: SHEET_CELL * LIST_ROWS,
        channels: 3,
        background: '#fff',
      },
    })
      .composite(things)
      .png()
      .toBuffer();
  }

  private async sheetThings(file: string, size: number, radius = 0) {
    const { data } = await this.readPicture(
      file,
      SHEET_CELL * LIST_COLUMNS,
      SHEET_CELL * LIST_ROWS,
      { fit: 'fill' }
    );
    return Promise.all(
      Array.from({ length: LIST_THINGS }, async (_value, cell) =>
        this.screen(
          await sharp(data)
            .extract({
              left: (cell % LIST_COLUMNS) * SHEET_CELL,
              top: Math.floor(cell / LIST_COLUMNS) * SHEET_CELL,
              width: SHEET_CELL,
              height: SHEET_CELL,
            })
            .toBuffer(),
          { left: 0, top: 0, width: size, height: size },
          radius
        )
      )
    );
  }

  private slide(
    background: string,
    under: string,
    pictures: OverlayOptions[],
    over: string,
    file: string
  ) {
    return sharp(
      this.svg(
        `<rect width="${WIDTH}" height="${SLIDE_HEIGHT}" fill="${background}"/>${under}`,
        SLIDE_HEIGHT
      )
    )
      .composite([...pictures, { input: this.svg(over, SLIDE_HEIGHT) }])
      .flatten()
      .jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
      .toFile(file);
  }

  // says that there is more to the right
  private arrow() {
    return `<g transform="translate(${WIDTH - 118} ${
      SLIDE_HEIGHT - 118
    })" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><circle r="52" fill="${INK}" stroke="none"/><path d="M-22 0H22M4 -18L22 0L4 18"/></g>`;
  }

  // Two slides: the hook over four of the things, then all of them in rows
  private async renderList(
    { directory, lines, format, captionStyle }: RenderJob,
    { rows, things, ending }: VideoListDto,
    sheet?: string
  ) {
    const { background } = FORMAT_LOOKS[format];
    const ink = { fill: INK, flat: true };
    const files = [0, 1].map((index) => join(directory, `slide${index}.jpg`));

    const hook = await this.words(
      lines[0],
      STYLES[captionStyle],
      {
        top: SLIDE_EDGE,
        height: sheet ? HOOK_PICTURE.top - 40 - SLIDE_EDGE : 1130,
        width: TEXT_WIDTH,
        middle: true,
      },
      [160, 140, 120, 100, 86, 74, 62]
    );
    const { top, size, gap } = HOOK_PICTURE;
    const hookPictures = sheet ? await this.sheetThings(sheet, size, 44) : [];
    await this.slide(
      background,
      hook.body,
      hookPictures.length
        ? HOOK_THINGS.map((place, index) => ({
            input: hookPictures[things[place].cell],
            left: (WIDTH - gap) / 2 - size + (index % 2) * (size + gap),
            top: top + Math.floor(index / 2) * (size + gap),
          }))
        : [],
      this.arrow(),
      files[0]
    );

    const title = await this.words(
      lines[1],
      ink,
      { top: 44, height: LIST.top - 64, width: 940, middle: true },
      [76, 68, 60, 52, 44, 38, 32]
    );
    const height =
      ((ending.trim() ? LIST.bottom : LIST.tall) - LIST.top) / LIST_ROWS;
    const width = LIST.row + LIST.cell * LIST_COLUMNS;
    const cellsLeft = LIST.left + LIST.row;
    const names = await Promise.all([
      ...rows.map((name, row) =>
        this.words(
          name,
          ink,
          {
            top: LIST.top + row * height,
            height,
            width: LIST.row - 26,
            center: LIST.left + LIST.row / 2,
            middle: true,
          },
          [34, 30, 26, 22, 18]
        )
      ),
      ...things.map(({ name }, index) => {
        const bottom =
          LIST.top + (Math.floor(index / LIST_COLUMNS) + 1) * height;
        const room = sheet ? THING.name : height - 24;
        return this.words(
          name,
          ink,
          {
            top: bottom - room - (sheet ? 8 : 12),
            height: room,
            width: LIST.cell - 18,
            center: cellsLeft + ((index % LIST_COLUMNS) + 0.5) * LIST.cell,
            middle: true,
          },
          sheet ? [27, 24, 21] : [46, 40, 34, 29, 25, 21]
        );
      }),
      ...(ending.trim()
        ? [
            this.words(
              ending,
              { fill: '#fff', flat: true },
              {
                ...LIST_ENDING,
                width: LIST_ENDING.width - 70,
                center: LIST.left + LIST_ENDING.width / 2,
                middle: true,
              },
              [50, 44, 38, 33, 28, 24]
            ),
          ]
        : []),
    ]);
    const pictures = sheet ? await this.sheetThings(sheet, THING.picture) : [];
    await this.slide(
      background,
      [
        title.body,
        `<rect x="${LIST.left}" y="${LIST.top}" width="${width}" height="${
          height * LIST_ROWS
        }" fill="#fff"/>`,
        ...LIST_COLORS.map(
          (color, row) =>
            `<rect x="${LIST.left}" y="${LIST.top + row * height}" width="${
              LIST.row
            }" height="${height}" fill="${color}"/>`
        ),
        ending.trim()
          ? `<rect x="${LIST.left}" y="${LIST_ENDING.top}" width="${LIST_ENDING.width}" height="${LIST_ENDING.height}" rx="32" fill="${INK}"/>`
          : '',
      ].join(''),
      pictures.length
        ? things.map(({ cell }, index) => ({
            input: pictures[cell],
            left: Math.round(
              cellsLeft +
                (index % LIST_COLUMNS) * LIST.cell +
                (LIST.cell - THING.picture) / 2
            ),
            top: Math.round(
              LIST.top +
                Math.floor(index / LIST_COLUMNS) * height +
                (height - THING.name - 8 - THING.picture) / 2 +
                4
            ),
          }))
        : [],
      [
        ...names.map(({ body }) => body),
        ...[1, 2].map(
          (row) =>
            `<rect x="${LIST.left}" y="${
              LIST.top + row * height - 2
            }" width="${width}" height="4" fill="${INK}"/>`
        ),
        `<rect x="${LIST.left}" y="${LIST.top}" width="${width}" height="${
          height * LIST_ROWS
        }" fill="none" stroke="${INK}" stroke-width="5"/>`,
        `<rect x="${cellsLeft - 2}" y="${LIST.top}" width="4" height="${
          height * LIST_ROWS
        }" fill="${INK}"/>`,
      ].join(''),
      files[1]
    );
    return files;
  }

  // One picture for each line: the title, then the numbered tips
  async renderSlides(job: RenderJob & { pictures: (string | undefined)[] }) {
    const { directory, pictures, lines, format, captionStyle, list } = job;
    if (list) {
      return this.renderList(job, list, pictures[0]);
    }
    const files: string[] = [];
    for (const [index, line] of lines.entries()) {
      const added = pictures[index]
        ? await this.picture(pictures[index]!)
        : undefined;
      const start = SLIDE_EDGE + (index ? NUMBER + 26 : 0);
      const { body, bottom } = await this.words(
        line,
        STYLES[captionStyle],
        {
          top: start,
          height: (added ? PICTURE.top - 40 : 1130) - start,
          width: TEXT_WIDTH,
        },
        added ? [92, 82, 72, 62, 54, 46] : [132, 116, 100, 86, 74, 62]
      );
      const number = index ? this.number(index, SLIDE_EDGE) : '';
      // words alone sit in the middle of the slide
      const down = added ? 0 : (SLIDE_HEIGHT - SLIDE_EDGE - bottom) / 2;
      const outline = added
        ? `<rect x="${added.box.left - 4}" y="${added.box.top - 4}" width="${
            added.box.width + 8
          }" height="${
            added.box.height + 8
          }" rx="44" fill="none" stroke="${INK}" stroke-width="8"/>`
        : '';
      const next = index < lines.length - 1 ? this.arrow() : '';
      const file = join(directory, `slide${index}.jpg`);
      await this.slide(
        FORMAT_LOOKS[format].background,
        `<g transform="translate(0 ${down})">${number}${body}</g>`,
        added
          ? [{ input: added.image, left: added.box.left, top: added.box.top }]
          : [],
        outline + next,
        file
      );
      files.push(file);
    }
    return files;
  }

  // The voice at the loudness of other videos, as long as the video
  private async voice(file: string, seconds: number, output: string) {
    try {
      await this.ffmpeg([
        ...['-protocol_whitelist', 'file', '-f', 'wav', '-i', file, '-af'],
        [
          'loudnorm=I=-16:TP=-1.5:LRA=11',
          'aresample=48000',
          'aformat=channel_layouts=stereo',
          'apad',
          `atrim=duration=${seconds}`,
          `afade=t=out:st=${seconds - 0.2}:d=0.2`,
        ].join(','),
        ...[...THREADS, '-t', String(seconds), '-f', 'wav', output],
      ]);
    } catch (err) {
      console.error('Could not read a voice recording:', err);
      throw refusedFile(err)
        ? new UnreadableRecording(
            'We could not read your voice recording. Record it again.'
          )
        : err;
    }
    return output;
  }

  async render({
    directory,
    recording,
    voice,
    picture,
    lines,
    format,
    captionStyle,
  }: RenderJob & { recording: string; voice?: string; picture?: string }) {
    const file = (name: string) => join(directory, name);
    const style = STYLES[captionStyle];
    const look = FORMAT_LOOKS[format];
    const { speed, seconds, used, starts } = recordingHalves(
      await this.duration(recording)
    );

    const still = await this.still(recording, used / 2, file('still.png'));
    const { width = 0, height = 0 } = await sharp(still).metadata();
    const box = this.fit(width, height, SCREEN.top);
    const radius = height > width ? 44 : 24;
    const outline = (top: number) =>
      `<rect x="${box.left - 5}" y="${top - 5}" width="${
        box.width + 10
      }" height="${box.height + 10}" rx="${
        radius + 5
      }" fill="none" stroke="${INK}" stroke-width="10"/>`;
    const fill = (color: string, top = 0) =>
      `<rect y="${top}" width="${WIDTH}" height="${
        HEIGHT - top
      }" fill="${color}"/>`;
    const plate = (body: string) =>
      sharp(this.svg(body)).png({ compressionLevel: 1 });
    const captions = {
      top: TEXT_TOP,
      // a number needs some of the room
      height: SCREEN.top - TEXT_TOP - (look.steps ? 70 : 50),
      width: TEXT_WIDTH,
      middle: true,
    };

    // opening: the words, and the app arriving from below
    const opening = await this.words(
      lines[0],
      look.comment ? { fill: INK, flat: true } : style,
      {
        top: TEXT_TOP + (look.before || look.comment ? BADGE + 30 : 0),
        height: look.comment ? 460 : 560,
        width: look.comment ? COMMENT.wordsWidth : TEXT_WIDTH,
      },
      look.comment ? [84, 76, 68, 60, 52, 44] : [104, 92, 80, 70, 60, 50]
    );
    await plate(
      (picture ? '' : fill(look.before || look.background)) +
        (look.comment ? this.comment(opening.bottom) : '') +
        opening.body +
        (look.before
          ? this.badge(TEXT_TOP, '#d1333d', 'M-19 -19L19 19M19 -19L-19 19')
          : '')
    ).toFile(file('opening.png'));
    const screen = await this.screen(still, box, radius);
    const phone = (name: string, top: number, behind = '') =>
      plate(behind)
        .composite([
          { input: screen, left: box.left, top },
          { input: this.svg(outline(top)) },
        ])
        .toFile(file(name));
    await phone('phone.png', box.top);
    if (picture) {
      // twice the size of the video, or the slow zoom would move in jumps
      const { data } = await this.readPicture(picture, WIDTH * 2, HEIGHT * 2, {
        fit: 'cover',
      });
      await sharp(data)
        .flatten({ background: look.background })
        .png({ compressionLevel: 1 })
        .toFile(file('picture.png'));
    }
    // it stops under the words even if that leaves the end of the phone off
    // the screen
    const rest = look.before
      ? COMPARED_TOP
      : Math.max(
          box.top,
          Math.round(opening.bottom + (look.comment ? COMMENT.under : 0) + 60)
        );
    await phone(
      'arriving.png',
      rest,
      look.before &&
        fill(look.background, HALF) +
          this.badge(HALF - BADGE / 2, '#1f8a5b', 'M-23 2L-7 18L23 -15')
    );

    // the recording plays under a plate with a rounded hole cut into it
    for (const scene of [0, 1]) {
      const { body } = await this.words(
        lines[scene + 1],
        style,
        captions,
        [84, 76, 68, 60, 52, 44]
      );
      await plate(
        `<path fill-rule="evenodd" fill="${
          look.background
        }" d="M0 0H${WIDTH}V${HEIGHT}H0ZM${box.left + radius} ${box.top}h${
          box.width - radius * 2
        }a${radius} ${radius} 0 0 1 ${radius} ${radius}v${
          box.height - radius * 2
        }a${radius} ${radius} 0 0 1 -${radius} ${radius}h-${
          box.width - radius * 2
        }a${radius} ${radius} 0 0 1 -${radius} -${radius}v-${
          box.height - radius * 2
        }a${radius} ${radius} 0 0 1 ${radius} -${radius}z"/>${outline(
          box.top
        )}${
          look.steps ? this.number(scene + 1, box.top - NUMBER / 2 - 5) : ''
        }${body}`
      ).toFile(file(`scene${scene}.png`));
    }

    const ending = await this.words(
      lines[3],
      style,
      { top: 560, height: 700, width: TEXT_WIDTH, middle: true },
      [112, 100, 88, 76, 64, 52]
    );
    await plate(fill(look.background) + ending.body).toFile(file('ending.png'));

    const image = (name: string, duration: number) => [
      ...THREADS,
      ...['-loop', '1', '-framerate', String(FPS), '-t', String(duration)],
      ...['-i', file(name)],
    ];
    const segment = (start: number) => [
      ...['-ss', String(start), '-t', String(used)],
      ...this.source(recording),
    ];
    // drawn in rgb: the words are rgb and the recording brings its own colours
    const overlay = (position: string) => `overlay=${position}:format=gbrp`;
    // eases out over 0.9 seconds after a short wait
    const away = HEIGHT - (look.before ? HALF - BADGE / 2 : box.top - 10);
    const slide =
      look.arrives === undefined
        ? '0:0'
        : `x=0:y='${away}*pow(1-min(max(t-${look.arrives},0)/0.9,1),3)'`;
    const scene = (index: number, input: number) =>
      [
        `[${input}:v]setpts=PTS/${speed},fps=${FPS}:start_time=0,scale=${box.width}:${box.height},setsar=1,tpad=stop_mode=clone:stop_duration=${seconds}[r${index}]`,
        `[${input + 1}:v][r${index}]${overlay(
          `${box.left}:${box.top}:eof_action=pass`
        )}[c${index}]`,
        `[c${index}][${input + 2}:v]${overlay(
          '0:0'
        )},trim=duration=${seconds},setpts=PTS-STARTPTS,setsar=1[s${index}]`,
      ].join(';');
    const frames = OPENING_SECONDS * FPS;
    const total = OPENING_SECONDS + seconds * 2 + ENDING_SECONDS;

    await this.ffmpeg(
      [
        ...image('opening.png', OPENING_SECONDS),
        ...(picture
          ? [...THREADS, '-i', file('picture.png')]
          : image('arriving.png', OPENING_SECONDS)),
        ...segment(starts[0]),
        ...image('phone.png', seconds),
        ...image('scene0.png', seconds),
        ...segment(starts[1]),
        // its own input each time: one split over the scenes keeps every frame of
        // the wait in memory
        ...image('phone.png', seconds),
        ...image('scene1.png', seconds),
        ...image('ending.png', ENDING_SECONDS),
        // some platforms refuse a video without a sound track
        ...(voice
          ? ['-i', await this.voice(voice, total, file('voice.wav'))]
          : [
              ...['-f', 'lavfi', '-t', String(total)],
              ...['-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'],
            ]),
        '-filter_complex',
        [
          `${
            picture
              ? `[1:v]zoompan=z='1+${PICTURE_ZOOM}*on/${frames}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${frames}:s=${WIDTH}x${HEIGHT}:fps=${FPS}[picture];[picture][0:v]${overlay(
                  '0:0'
                )}`
              : `[0:v][1:v]${overlay(slide)}`
          },trim=duration=${OPENING_SECONDS},setpts=PTS-STARTPTS,setsar=1[opening]`,
          scene(0, 2),
          scene(1, 5),
          `[8:v]format=gbrp,setsar=1[ending]`,
          `[opening][s0][s1][ending]concat=n=4:v=1:a=0,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[video]`,
        ].join(';'),
        ...['-map', '[video]', '-map', '9:a', '-t', String(total)],
        ...['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20'],
        ...['-profile:v', 'high', ...THREADS, '-r', String(FPS)],
        ...['-colorspace', 'bt709', '-color_primaries', 'bt709'],
        ...['-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '128k'],
        ...['-movflags', '+faststart', '-map_metadata', '-1'],
        file('video.mp4'),
      ],
      6
    );
    await this.ffmpeg([
      ...THREADS,
      ...['-ss', String(COVER_SECONDS), '-i', file('video.mp4')],
      ...THREADS,
      ...['-frames:v', '1', '-update', '1', '-q:v', '3', file('cover.jpg')],
    ]);

    return { video: file('video.mp4'), thumbnail: file('cover.jpg') };
  }
}
