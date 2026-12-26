import type {
  CaptionStyle,
  MakeVideoDto,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';

export type Recording = { id: string; path: string; name: string };

// What the person edits. Nothing of it is saved until a video is made
export type Draft = Omit<
  MakeVideoDto,
  'recordingId' | 'voiceId' | 'pictures'
> & {
  recording: Recording | null;
  voice?: Recording | null;
  pictures?: (Recording | null)[];
};

export type Script = Pick<
  Draft,
  'openings' | 'lines' | 'caption' | 'pictureIdea'
>;

export type VideoProject = Draft & {
  id: string;
  status: 'making' | 'completed' | 'failed';
  error: string | null;
  mediaId: string | null;
  path: string | null;
  thumbnail: string | null;
  slides: Recording[];
  createdAt: string;
};

export type VideoProjects = {
  credits: { left: number; limit: number; monthly: boolean };
  cost: number;
  pictureCost: number;
  projects: VideoProject[];
};

export const CAPTION_LOOK: Record<
  CaptionStyle,
  { label: string; text: string }
> = {
  box: { label: 'Box', text: 'text-white bg-[#111]' },
  yellow: { label: 'Yellow', text: 'text-[#ffe14a] bg-[#111]' },
  shadow: {
    label: 'Shadow',
    text: 'text-white [text-shadow:0_0.03em_0.14em_rgba(0,0,0,0.75)]',
  },
};

// The caption belongs to the post and not to the video, so changing it does
// not ask for a new video
export const sameVideo = (draft: Draft, project: VideoProject) =>
  draft.captionStyle === project.captionStyle &&
  draft.recording?.id === project.recording?.id &&
  draft.voice?.id === project.voice?.id &&
  draft.lines.every(
    (line, index) =>
      line === project.lines[index] &&
      draft.pictures?.[index]?.id === project.pictures?.[index]?.id
  );
