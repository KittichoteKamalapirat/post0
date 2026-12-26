import { execFileSync, spawnSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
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
