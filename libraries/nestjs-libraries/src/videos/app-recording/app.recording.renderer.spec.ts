import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import { FORMAT_LOOKS } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import {
  AppRecordingRenderer,
  UnreadableRecording,
} from './app.recording.renderer';

// Runs the real encoder, so only where it is installed
const installed = !spawnSync('ffmpeg', ['-version']).error;
const withFfmpeg = installed ? describe : describe.skip;

const probe = (file: string) => {
  const { streams, format } = JSON.parse(
    execFileSync('ffprobe', [
      ...['-v', 'error', '-show_entries'],
      'stream=codec_type,codec_name,width,height,pix_fmt:format=duration',
      ...['-of', 'json', file],
    ]).toString()
  );
  return {
    seconds: Number(format.duration),
    video: streams.find((p: any) => p.codec_type === 'video'),
    audio: streams.find((p: any) => p.codec_type === 'audio'),
  };
};

withFfmpeg('AppRecordingRenderer', () => {
  let directory: string;
  const job = (recording: string) => ({
    directory,
    recording,
    lines: ['Stop retyping recipes', 'Paste a link', 'วางลิงก์', 'Try it'],
    format: 'hook' as const,
    captionStyle: 'box' as const,
  });

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'renderer-spec-'));
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));

  it('makes a vertical video that every channel accepts from a short recording', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);

    const { video, thumbnail } = await new AppRecordingRenderer().render(
      job(recording)
    );

    const made = probe(video);
    expect(made.video).toMatchObject({
      codec_name: 'h264',
      width: 1080,
      height: 1920,
      pix_fmt: 'yuv420p',
    });
    expect(made.audio.codec_name).toBe('aac');
    // 3 s opening, two scenes of at least 2.5 s, 2.5 s ending
    expect(made.seconds).toBeGreaterThan(10);
    expect(made.seconds).toBeLessThan(11);
    expect(probe(thumbnail).video).toMatchObject({ width: 1080, height: 1920 });
  }, 90000);

  // the average colour of a small square
  const colour = (file: string, x: number, y: number, at = 0) => [
    ...execFileSync('ffmpeg', [
      ...['-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1'],
      ...['-vf', `crop=20:20:${x}:${y},scale=1:1:flags=area`],
      ...['-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
    ]),
  ];

  const off = (seen: number[], color: string) =>
    Math.max(
      ...seen.map((value, i) =>
        Math.abs(value - parseInt(color.slice(1 + i * 2, 3 + i * 2), 16))
      )
    );

  it('opens a comparison on the old way with the app under it', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);

    const { video, thumbnail } = await new AppRecordingRenderer().render({
      ...job(recording),
      format: 'compare',
    });

    const { before, background } = FORMAT_LOOKS.compare;
    expect(off(colour(thumbnail, 20, 880), before!)).toBeLessThan(12);
    expect(off(colour(thumbnail, 20, 1000), background)).toBeLessThan(12);
    // the gap between the tick and the app, and nothing of it at the start
    expect(off(colour(thumbnail, 530, 1030), background)).toBeLessThan(12);
    expect(off(colour(video, 530, 1500, 0.5), before!)).toBeLessThan(12);
    // the app, the cross and the tick
    expect(off(colour(thumbnail, 530, 1500), '#ff0000')).toBeLessThan(30);
    expect(off(colour(thumbnail, 500, 235), '#d1333d')).toBeLessThan(30);
    expect(off(colour(thumbnail, 495, 940), '#1f8a5b')).toBeLessThan(30);
  }, 90000);

  it('puts a voice over the video and keeps the length of the video', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);
    const voice = join(directory, 'voice');
    // quiet, and it ends before the video does
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'sine=d=5:r=48000,volume=0.2'],
      ...['-f', 'wav', voice],
    ]);

    const { video } = await new AppRecordingRenderer().render({
      ...job(recording),
      voice,
    });

    const made = probe(video);
    expect(made.seconds).toBeGreaterThan(10);
    expect(made.seconds).toBeLessThan(11);
    const loudness = (from: number) =>
      Number(
        /mean_volume: (\S+) dB/.exec(
          spawnSync('ffmpeg', [
            ...['-hide_banner', '-ss', String(from), '-t', '2', '-i', video],
            ...['-vn', '-af', 'volumedetect', '-f', 'null', '-'],
          ]).stderr.toString()
        )![1]
      );
    expect(loudness(1)).toBeGreaterThan(-24);
    expect(loudness(7)).toBeLessThan(-70);

    writeFileSync(voice, 'not a sound');
    await expect(
      new AppRecordingRenderer().render({ ...job(recording), voice })
    ).rejects.toThrow('We could not read your voice recording');
  }, 90000);

  it('shows one feature from the start and numbers its steps', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);

    const { video } = await new AppRecordingRenderer().render({
      ...job(recording),
      format: 'feature',
    });

    expect(off(colour(video, 530, 1500, 0), '#ff0000')).toBeLessThan(30);
    // left of the digit, on the upper edge of the app
    expect(off(colour(video, 492, 525, 4), '#242b2e')).toBeLessThan(30);
  }, 90000);

  it('opens on the comment of a viewer and brings the app under it', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);

    const { video } = await new AppRecordingRenderer().render({
      ...job(recording),
      format: 'comment',
    });

    const { background } = FORMAT_LOOKS.comment;
    expect(off(colour(video, 110, 330, 0.5), '#ffffff')).toBeLessThan(12);
    expect(off(colour(video, 530, 1500, 0.5), background)).toBeLessThan(12);
    expect(off(colour(video, 530, 1500, 2.5), '#ff0000')).toBeLessThan(30);
  }, 90000);

  it('fills the opening with a picture and keeps the app for later', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=360x640:d=2:r=15'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);
    // a blue frame around green, so that coming closer shows less blue
    const picture = join(directory, 'opening');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=lime:s=1024x1536'],
      ...['-vf', 'pad=1024:iw*1.5:0:0,drawbox=y=1450:h=86:color=blue:t=fill'],
      ...['-frames:v', '1', '-f', 'image2', '-c:v', 'png', picture],
    ]);

    const { video } = await new AppRecordingRenderer().render({
      ...job(recording),
      format: 'ai',
      picture,
    });

    expect(probe(video).seconds).toBeLessThan(11);
    expect(off(colour(video, 530, 1500, 0), '#00ff00')).toBeLessThan(30);
    expect(off(colour(video, 530, 1500, 2.5), '#00ff00')).toBeLessThan(30);
    expect(off(colour(video, 530, 1840, 0), '#0000ff')).toBeLessThan(30);
    expect(off(colour(video, 530, 1840, 2.9), '#00ff00')).toBeLessThan(30);
    expect(off(colour(video, 530, 1500, 4), '#ff0000')).toBeLessThan(30);

    writeFileSync(picture, 'no picture');
    await expect(
      new AppRecordingRenderer().render({
        ...job(recording),
        format: 'ai',
        picture,
      })
    ).rejects.toBeInstanceOf(UnreadableRecording);
  }, 90000);

  it('makes a picture of each line that Instagram takes in a carousel', async () => {
    const picture = join(directory, 'picture');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=360x780'],
      ...['-frames:v', '1', '-f', 'image2', '-c:v', 'png', picture],
    ]);

    const slides = await new AppRecordingRenderer().renderSlides({
      ...job(''),
      format: 'tips',
      pictures: ['', picture],
    });

    expect(slides).toHaveLength(4);
    for (const slide of slides) {
      expect(probe(slide).video).toMatchObject({
        codec_name: 'mjpeg',
        width: 1080,
        height: 1350,
      });
    }
    const { background } = FORMAT_LOOKS.tips;
    // the picture runs off the bottom, the slide without one stays empty there
    expect(off(colour(slides[1], 530, 1300), '#ff0000')).toBeLessThan(30);
    expect(off(colour(slides[2], 530, 1300), background)).toBeLessThan(12);
    // only the last slide has no arrow
    expect(off(colour(slides[2], 925, 1222), '#242b2e')).toBeLessThan(30);
    expect(off(colour(slides[3], 925, 1222), background)).toBeLessThan(12);
  });

  describe('a ranking', () => {
    const COLORS = [
      ...['#cc2222', '#22aa22', '#2244cc', '#cc8800', '#880088', '#008888'],
      ...['#333333', '#885522', '#cc66aa', '#557733', '#226677', '#aa4400'],
    ];
    // three in a row and never quite in the middle, as the AI draws them
    const drawn = (colors: string[]) =>
      sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="1024" height="1536" fill="#f8f7f5"/>${colors
            .map((color, i) => {
              const x = (i % 3) * 341 + 30 + ((i * 37) % 50);
              const y = Math.floor(i / 3) * 384 + 50 + ((i * 53) % 70);
              // with a smudge around it that is hardly there
              return `<rect x="${x}" y="${y}" width="230" height="230" fill="#eeedeb"/><circle cx="${
                x + 115
              }" cy="${y + 115}" r="115" fill="${color}"/>`;
            })
            .join('')}</svg>`
        )
      )
        .png()
        .toBuffer();
    const things = COLORS.map((_color, cell) => ({
      name: `Thing ${cell}`,
      shows: 'a thing',
      cell,
    }));
    const list = { rows: ['Best', 'Fine', 'Never'], things, ending: 'Try it' };

    it('finds the twelve things and puts each in its own place', async () => {
      const sheet = join(directory, 'sheet.png');
      writeFileSync(
        sheet,
        await new AppRecordingRenderer().tidySheet(await drawn(COLORS))
      );

      expect(probe(sheet).video).toMatchObject({ width: 1280, height: 960 });
      COLORS.forEach((color, i) => {
        const [x, y] = [(i % 4) * 320, Math.floor(i / 4) * 320];
        // a little lighter with the white
        expect(off(colour(sheet, x + 150, y + 150), color)).toBeLessThan(24);
        // the smudge is gone
        expect(colour(sheet, x + 18, y + 18)).toEqual([255, 255, 255]);
        // white between it and the next one
        if (i % 4 < 3) {
          expect(off(colour(sheet, x + 310, y + 150), '#ffffff')).toBeLessThan(
            3
          );
        }
      });
    });

    it('takes one pale thing, and refuses a sheet where more are missing', async () => {
      const without = async (...missing: number[]) =>
        new AppRecordingRenderer().tidySheet(
          await drawn(
            COLORS.map((color, i) => (missing.includes(i) ? '#f8f7f5' : color))
          )
        );
      const sheet = join(directory, 'sheet.png');
      writeFileSync(sheet, await without(7));
      expect(off(colour(sheet, 150, 150), COLORS[0])).toBeLessThan(20);
      await expect(without(7, 8)).rejects.toThrow('drawn');
    });

    it('refuses things on a dark background', async () => {
      const dark = sharp({
        create: { width: 1024, height: 1536, channels: 3, background: '#222' },
      });
      await expect(
        new AppRecordingRenderer().tidySheet(await dark.png().toBuffer())
      ).rejects.toThrow('white');
    });

    it('makes two slides, and a picture moves with its thing', async () => {
      const renderer = new AppRecordingRenderer();
      const sheet = join(directory, 'sheet.png');
      writeFileSync(sheet, await renderer.tidySheet(await drawn(COLORS)));
      const moved = [...things];
      [moved[0], moved[4]] = [moved[4], moved[0]];

      const slides = await renderer.renderSlides({
        ...job(''),
        lines: ['Ranked', 'Dinner habits'],
        format: 'ranking',
        list: { ...list, things: moved },
        pictures: [sheet],
      });

      expect(slides).toHaveLength(2);
      for (const slide of slides) {
        expect(probe(slide).video).toMatchObject({ width: 1080, height: 1350 });
      }
      // the first of each of the two upper rows, in the list and on the hook
      expect(off(colour(slides[1], 245, 340), COLORS[4])).toBeLessThan(20);
      expect(off(colour(slides[1], 245, 650), COLORS[0])).toBeLessThan(20);
      expect(off(colour(slides[0], 360, 780), COLORS[4])).toBeLessThan(20);
      // the line under the list
      expect(off(colour(slides[1], 60, 1240), '#242b2e')).toBeLessThan(20);
    });

    it('needs neither pictures nor a line under the list', async () => {
      const slides = await new AppRecordingRenderer().renderSlides({
        ...job(''),
        lines: ['จัดอันดับ', 'มื้อเย็น'],
        format: 'ranking',
        list: { ...list, ending: ' ' },
        pictures: [],
      });

      // the list takes the room of the line
      expect(off(colour(slides[1], 60, 1240), '#8ec5f4')).toBeLessThan(20);
    });
  });

  it('refuses a picture that is something else with another name', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const picture = join(directory, 'picture');
    writeFileSync(
      picture,
      '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'
    );

    await expect(
      new AppRecordingRenderer().renderSlides({
        ...job(''),
        format: 'tips',
        pictures: [picture],
      })
    ).rejects.toBeInstanceOf(UnreadableRecording);
  });

  it('refuses a recording larger than 4K before reading it', async () => {
    const recording = join(directory, 'recording');
    execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=s=4200x64:d=1:r=5'],
      ...['-pix_fmt', 'yuv420p', '-f', 'mp4', recording],
    ]);

    await expect(
      new AppRecordingRenderer().render(job(recording))
    ).rejects.toThrow(/larger than 4K/);
  });

  it('does not blame the recording when the encoder is missing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const path = process.env.PATH;
    process.env.PATH = directory;
    try {
      const failure = await new AppRecordingRenderer()
        .render(job(join(directory, 'recording')))
        .catch((err) => err);
      expect(failure).toMatchObject({ code: 'ENOENT' });
      expect(failure).not.toBeInstanceOf(UnreadableRecording);
    } finally {
      process.env.PATH = path;
    }
  });

  it('refuses a file that is no recording', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const recording = join(directory, 'recording');
    // a playlist could make the encoder open other files
    writeFileSync(recording, '#EXTM3U\n#EXTINF:1,\nfile:///etc/passwd\n');

    await expect(
      new AppRecordingRenderer().render(job(recording))
    ).rejects.toBeInstanceOf(UnreadableRecording);
  });
});
