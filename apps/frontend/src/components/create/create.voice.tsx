'use client';

import { FC, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Mic, Square } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { useToaster } from '@post0/react/toaster/toaster';
import { pillOutlineClassName } from '@post0/frontend/components/design/primitives';
import { LONGEST_VIDEO } from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { RecordingButton } from '@post0/frontend/components/create/create.start';
import { useVideoActions } from '@post0/frontend/components/create/use.video.projects';
import type { Recording } from '@post0/frontend/components/create/create.types';

// "missing" means that an own voice was picked and not recorded yet
// and "asking" that the browser asks for the microphone
export type VoiceState =
  | 'idle'
  | 'missing'
  | 'asking'
  | 'recording'
  | 'saving';

const RATE = 48000;

// Every browser records in its own format, and all of them can turn a sound
// into samples. A wav of those is the one kind of file the server has to read
const toWav = async (sound: Blob) => {
  const decoder = new OfflineAudioContext(1, 1, RATE);
  const decoded = await decoder.decodeAudioData(await sound.arrayBuffer());
  const length = Math.ceil(Math.min(decoded.duration, LONGEST_VIDEO) * RATE);
  const mono = new OfflineAudioContext(1, length, RATE);
  const source = mono.createBufferSource();
  source.buffer = decoded;
  source.connect(mono.destination);
  source.start();
  const samples = (await mono.startRendering()).getChannelData(0);

  const wav = new DataView(new ArrayBuffer(44 + length * 2));
  const text = (at: number, value: string) =>
    [...value].forEach((letter, i) =>
      wav.setUint8(at + i, letter.charCodeAt(0))
    );
  text(0, 'RIFF');
  wav.setUint32(4, 36 + length * 2, true);
  text(8, 'WAVEfmt ');
  wav.setUint32(16, 16, true);
  // uncompressed, one channel, 16 bits
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, RATE, true);
  wav.setUint32(28, RATE * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  text(36, 'data');
  wav.setUint32(40, length * 2, true);
  samples.forEach((sample, i) =>
    wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sample)) * 32767, true)
  );
  return new Blob([wav], { type: 'audio/wav' });
};

export const CreateVoice: FC<{
  voice: Recording | null;
  onVoice: (voice: Recording | null) => void;
  disabled: boolean;
  // the preview shows the lines to read, and ends the recording when it ends
  playing: boolean;
  onPlaying: (playing: boolean) => void;
  state: VoiceState;
  onState: (state: VoiceState) => void;
}> = ({ voice, onVoice, disabled, playing, onPlaying, state, onState }) => {
  const t = useT();
  const toaster = useToaster();
  const { saveVoice } = useVideoActions();
  const [own, setOwn] = useState(!!voice);
  // "no voice" can be undone
  const [take, setTake] = useState(voice);
  const recorder = useRef<MediaRecorder | null>(null);
  const left = useRef(false);

  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      if (recorder.current?.state === 'recording') {
        recorder.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (!playing && recorder.current?.state === 'recording') {
      recorder.current.stop();
    }
  }, [playing]);

  const rest = voice ? 'idle' : 'missing';
  const save = async (sound: Blob) => {
    onState('saving');
    const wav = await toWav(sound).catch((): null => null);
    const { data, error } = wav
      ? await saveVoice(wav)
      : { data: undefined, error: null };
    if (left.current) {
      return;
    }
    onState(data ? 'idle' : rest);
    if (!data) {
      toaster.show(
        error ||
          t('create_voice_failed', 'Could not use this sound. Try again.'),
        'warning'
      );
      return;
    }
    setTake(data);
    onVoice(data);
  };

  const record = async () => {
    onPlaying(false);
    onState('asking');
    const stream =
      'MediaRecorder' in window &&
      (await navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .catch((): null => null));
    if (!stream || left.current) {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (!left.current) {
        onState(rest);
        toaster.show(
          t(
            'create_voice_no_microphone',
            'Allow your browser to use the microphone, then try again.'
          ),
          'warning'
        );
      }
      return;
    }
    onState('recording');
    const chunks: Blob[] = [];
    const current = new MediaRecorder(stream);
    current.ondataavailable = ({ data }) => chunks.push(data);
    current.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (!left.current) {
        // the microphone can also be unplugged halfway
        onPlaying(false);
        void save(new Blob(chunks, { type: current.mimeType }));
      }
    };
    recorder.current = current;
    current.start();
    onPlaying(true);
  };

  const busy = disabled || !['idle', 'missing'].includes(state);
  const options = [
    {
      name: t('create_voice_none', 'No voice, captions only'),
      checked: !own,
      pick: () => {
        setOwn(false);
        onState('idle');
        onVoice(null);
      },
    },
    {
      name: t('create_voice_own', 'My own recording'),
      checked: own,
      pick: () => {
        setOwn(true);
        onState(take ? 'idle' : 'missing');
        onVoice(take);
      },
    },
    { name: t('create_voice_ai', 'AI voice'), checked: false },
  ];

  return (
    <>
      {options.map(({ name, checked, pick }) => (
        <label
          key={name}
          className={clsx(
            'flex items-center gap-[10px] min-h-[44px] border-t border-post0-hair text-[14px]',
            !pick && 'text-post0-muted'
          )}
        >
          <input
            type="radio"
            name="create-voice"
            checked={checked}
            disabled={!pick || busy}
            onChange={() => pick?.()}
            className="w-[18px] h-[18px] accent-[var(--post0-ink)]"
          />
          {name}
          {!pick && (
            <span className="ms-auto text-[12px]">
              {t('create_coming_soon', 'Coming soon')}
            </span>
          )}
        </label>
      ))}
      {own && (
        <div className="pt-[12px] border-t border-post0-hair">
          <div className="flex flex-wrap gap-[8px]">
            <button
              type="button"
              disabled={busy && state !== 'recording'}
              onClick={() =>
                state === 'recording' ? onPlaying(false) : void record()
              }
              className={`${pillOutlineClassName} inline-flex gap-[8px] h-[44px] px-[18px] text-[14px]`}
            >
              {state === 'recording' ? (
                <Square size={16} aria-hidden className="text-post0-accent" />
              ) : (
                <Mic size={16} aria-hidden />
              )}
              {state === 'recording'
                ? t('create_voice_stop', 'Stop recording')
                : voice
                ? t('create_voice_again', 'Record again')
                : t('create_voice_record', 'Record')}
            </button>
            <RecordingButton
              recording={null}
              accept="audio/*,.m4a,.mp3,.wav"
              fileLabel={t('create_voice_file', 'Voice file')}
              addLabel={t('create_voice_use_file', 'Use a file')}
              uploading={false}
              progress={0}
              disabled={busy}
              onFiles={([file]) => file && void save(file)}
            />
          </div>
          <p
            role="status"
            className="mt-[10px] text-[13px] leading-[1.4] text-post0-muted"
          >
            {state === 'recording'
              ? t(
                  'create_voice_recording',
                  'Recording. Read the lines out loud while the preview plays.'
                )
              : state === 'saving'
              ? t('create_voice_saving', 'Saving your voice')
              : voice
              ? t(
                  'create_voice_ready',
                  'Your voice is added. Play the preview to hear it.'
                )
              : t(
                  'create_voice_hint',
                  'Press Record and read the lines while the preview plays. A longer sound is cut where the video ends.'
                )}
          </p>
        </div>
      )}
    </>
  );
};
