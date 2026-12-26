import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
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

    await expect(new AppRecordingRenderer().render(job(recording))).rejects.toThrow(
      /larger than 4K/
    );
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
