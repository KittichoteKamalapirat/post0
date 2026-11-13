'use client';

import { useCallback, useRef, useState } from 'react';
import {
  POST0_VIDEO_SPECS,
  type Post0VideoSpec,
} from '@gitroom/frontend/components/post0-site/post0-video-specs';

type VideoInfo = {
  name: string;
  type: string;
  bytes: number;
  seconds: number;
  width: number;
  height: number;
};

type Check = { ok: boolean; label: string };

const formatBytes = (bytes: number) =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toFixed(2)} GB`
    : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

// Round up when the clip is over a limit, so 180.03 s reads "3 min 1 s"
// instead of a contradictory "Too long: 3 min (max 3 min)".
const formatSeconds = (seconds: number, round = Math.round) => {
  const total = round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (!m) return `${s} s`;
  return s ? `${m} min ${s} s` : `${m} min`;
};

export const checkVideo = (info: VideoInfo, spec: Post0VideoSpec): Check[] => {
  const checks: Check[] = [];
  checks.push({
    ok: info.seconds <= spec.maxSeconds,
    label:
      info.seconds <= spec.maxSeconds
        ? `Length ${formatSeconds(info.seconds)} is within ${formatSeconds(spec.maxSeconds)}`
        : `Too long: ${formatSeconds(info.seconds, Math.ceil)} (max ${formatSeconds(spec.maxSeconds)})`,
  });
  if (spec.minSeconds) {
    checks.push({
      ok: info.seconds >= spec.minSeconds,
      label:
        info.seconds >= spec.minSeconds
          ? `At least ${spec.minSeconds} s long`
          : `Too short: needs at least ${spec.minSeconds} s`,
    });
  }
  checks.push({
    ok: info.bytes <= spec.maxBytes,
    label:
      info.bytes <= spec.maxBytes
        ? `File size ${formatBytes(info.bytes)} is under ${spec.maxBytesLabel}`
        : `File too big: ${formatBytes(info.bytes)} (max ${spec.maxBytesLabel})`,
  });
  const ratio = info.width / info.height;
  checks.push({
    ok: ratio <= spec.maxAspect,
    label:
      ratio <= spec.maxAspect
        ? `Shape ${info.width}×${info.height} is accepted`
        : `Wider than square (${info.width}×${info.height}); it will not count as a Short`,
  });
  if (spec.mimeTypes.length && info.type) {
    const ok = spec.mimeTypes.includes(info.type);
    checks.push({
      ok,
      label: ok
        ? `Format ${info.type.replace('video/', '').toUpperCase()} is supported`
        : `Format ${info.type} may be rejected; export as MP4`,
    });
  }
  return checks;
};

// Reads duration and dimensions with a <video> element. The file never leaves
// the browser.
const readVideo = (file: File) =>
  new Promise<VideoInfo>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const info = {
        name: file.name,
        type: file.type,
        bytes: file.size,
        seconds: video.duration,
        width: video.videoWidth,
        height: video.videoHeight,
      };
      URL.revokeObjectURL(url);
      if (!info.width || !info.height || !Number.isFinite(info.seconds)) {
        reject(new Error('unreadable'));
      } else {
        resolve(info);
      }
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('unreadable'));
    };
    video.src = url;
  });

export const VideoSpecChecker = () => {
  const [info, setInfo] = useState<VideoInfo | null>(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  // Counts picks, so a slow read of an earlier file can't overwrite the result
  // of a file picked after it.
  const latestPick = useRef(0);

  const onFile = useCallback(async (file?: File) => {
    const pick = ++latestPick.current;
    setError('');
    setInfo(null);
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
      setError('That does not look like a video file. Try an MP4 or MOV.');
      return;
    }
    try {
      const read = await readVideo(file);
      if (pick === latestPick.current) setInfo(read);
    } catch {
      if (pick !== latestPick.current) return;
      setError(
        'Your browser could not read this video. It may use a codec the browser does not support (common with HEVC on Windows). Try exporting as MP4 with H.264.'
      );
    }
  }, []);

  return (
    <div>
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onFile(event.dataTransfer.files?.[0]);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging
            ? 'border-[#151515] bg-[#f4f1ea]'
            : 'border-[#d9d4ca] bg-white hover:bg-[#fbfaf7]'
        }`}
      >
        <span className="text-lg font-semibold text-[#151515]">
          Drop a video here or tap to choose one
        </span>
        <span className="mt-2 text-sm text-[#78716c]">
          Checked in your browser. Your video is not uploaded.
        </span>
        <input
          type="file"
          accept="video/*"
          className="sr-only"
          onChange={(event) => {
            onFile(event.target.files?.[0]);
            // Lets the same file be picked again, e.g. after an error.
            event.target.value = '';
          }}
        />
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-[6px] bg-[#fbebeb] p-4 text-[#7f1d1d]">
          {error}
        </p>
      )}

      {info && (
        <div className="mt-6" aria-live="polite">
          <p className="text-sm text-[#625f58]">
            <span className="font-semibold text-[#151515]">{info.name}</span>:{' '}
            {info.width}×{info.height}, {formatSeconds(info.seconds)},{' '}
            {formatBytes(info.bytes)}
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {POST0_VIDEO_SPECS.map((spec) => {
              const checks = checkVideo(info, spec);
              const pass = checks.every((check) => check.ok);
              return (
                <div
                  key={spec.id}
                  className="rounded-[8px] border border-[#e5dfd5] bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-[#151515]">{spec.name}</h3>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        pass
                          ? 'bg-[#dcfce7] text-[#166534]'
                          : 'bg-[#fbebeb] text-[#7f1d1d]'
                      }`}
                    >
                      {pass ? 'Ready' : 'Needs changes'}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-2 text-sm leading-6">
                    {checks.map((check) => (
                      <li
                        key={check.label}
                        className={check.ok ? 'text-[#3f3b35]' : 'text-[#7f1d1d]'}
                      >
                        {check.ok ? '✓ ' : '✗ '}
                        {check.label}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-[#78716c]">
            Frame rate and codec can’t be read in the browser. Aim for 30 fps
            and H.264.
          </p>
        </div>
      )}
    </div>
  );
};
