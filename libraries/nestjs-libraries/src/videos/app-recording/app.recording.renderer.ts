/// <reference lib="es2022.intl" />
import { Injectable } from '@nestjs/common';
import { execFile } from 'child_process';
import { join } from 'path';
import { promisify } from 'util';
import sharp from 'sharp';
import {
  CaptionStyle,
  COVER_SECONDS,
  ENDING_SECONDS,
  FORMAT_LOOKS,
  OPENING_SECONDS,
  recordingHalves,
  VideoFormat,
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

const STYLES: Record<CaptionStyle, { fill: string; box?: string }> = {
  box: { fill: '#ffffff', box: '#111111' },
  yellow: { fill: '#ffe14a', box: '#111111' },
  shadow: { fill: '#ffffff' },
};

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
        font: `${FONT.replace(/'/g, '').replace(', sans-serif', '')} 800 ${size}`,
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
      if (!all.length || (isWordLike && !/['’\-@#$(]$/.test(all[all.length - 1]))) {
        return [...all, segment];
      }
      return [...all.slice(0, -1), all[all.length - 1] + segment];
    }, [] as string[]);

    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      if (line && (await this.textWidth((line + word).trim(), size)) > maxWidth) {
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
    style: { fill: string; box?: string },
    area: { top: number; height: number; width: number; middle?: boolean },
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
    const row = size * (style.box ? 1.36 : 1.2);
    const top = area.middle
      ? area.top + (area.height - lines.length * row) / 2
      : area.top;
    const padding = size * 0.36;
    const body = lines
      .map((line, index) => {
        const width = Math.min(widths[index], area.width) + padding * 2;
        const y = top + index * row;
        const box = style.box
          ? `<rect x="${(WIDTH - width) / 2}" y="${y}" width="${width}" height="${
              row + 1
            }" rx="${size * 0.22}" fill="${style.box}"/>`
          : '';
        // a word longer than the screen is squeezed instead of cut
        const squeeze =
          widths[index] > area.width
            ? ` textLength="${area.width}" lengthAdjust="spacingAndGlyphs"`
            : '';
        return `${box}<text x="${WIDTH / 2}" y="${
          y + row / 2 + size * 0.36
        }" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${size}" fill="${
          style.fill
        }"${style.box ? '' : ' filter="url(#shadow)"'}${squeeze}>${escape(
          line
        )}</text>`;
      })
      .join('');
    return { body, bottom: top + lines.length * row };
  }

  private svg(body: string) {
    return Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}"><defs><filter id="shadow" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="7" flood-color="#000" flood-opacity=".75"/></filter></defs>${body}</svg>`
    );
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

  async render({
    directory,
    recording,
    lines,
    format,
    captionStyle,
  }: {
    directory: string;
    recording: string;
    lines: string[];
    format: VideoFormat;
    captionStyle: CaptionStyle;
  }) {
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
    const outline = (top: number) => `<rect x="${box.left - 5}" y="${top - 5}" width="${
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
      height: SCREEN.top - TEXT_TOP - 50,
      width: TEXT_WIDTH,
      middle: true,
    };

    // opening: the words, and the app arriving from below
    const opening = await this.words(
      lines[0],
      style,
      {
        top: TEXT_TOP + (look.before ? BADGE + 30 : 0),
        height: 560,
        width: TEXT_WIDTH,
      },
      [104, 92, 80, 70, 60, 50]
    );
    await plate(
      fill(look.before || look.background) +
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
    // it stops under the words even if that leaves the end of the phone off
    // the screen
    const rest = look.before
      ? COMPARED_TOP
      : Math.max(box.top, Math.round(opening.bottom + 60));
    await phone(
      'arriving.png',
      rest,
      look.before &&
        fill(look.background, HALF) +
          this.badge(HALF - BADGE / 2, '#1f8a5b', 'M-23 2L-7 18L23 -15')
    );

    // the recording plays under a plate with a rounded hole cut into it
    for (const scene of [0, 1]) {
      const { body } = await this.words(lines[scene + 1], style, captions, [
        84, 76, 68, 60, 52, 44,
      ]);
      await plate(
        `<path fill-rule="evenodd" fill="${look.background}" d="M0 0H${WIDTH}V${HEIGHT}H0ZM${
          box.left + radius
        } ${box.top}h${box.width - radius * 2}a${radius} ${radius} 0 0 1 ${radius} ${radius}v${
          box.height - radius * 2
        }a${radius} ${radius} 0 0 1 -${radius} ${radius}h-${
          box.width - radius * 2
        }a${radius} ${radius} 0 0 1 -${radius} -${radius}v-${
          box.height - radius * 2
        }a${radius} ${radius} 0 0 1 ${radius} -${radius}z"/>${outline(box.top)}${body}`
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
    const away = HEIGHT - (look.before ? HALF - BADGE / 2 : rest);
    const slide = `x=0:y='${away}*pow(1-min(max(t-${look.arrives},0)/0.9,1),3)'`;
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
    const total = OPENING_SECONDS + seconds * 2 + ENDING_SECONDS;

    await this.ffmpeg(
      [
        ...image('opening.png', OPENING_SECONDS),
        ...image('arriving.png', OPENING_SECONDS),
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
        ...['-f', 'lavfi', '-t', String(total)],
        ...['-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'],
        '-filter_complex',
        [
          `[0:v][1:v]${overlay(
            slide
          )},trim=duration=${OPENING_SECONDS},setpts=PTS-STARTPTS,setsar=1[opening]`,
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
