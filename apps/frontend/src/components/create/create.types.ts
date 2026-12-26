import { isEqual } from 'lodash';
import type {
  CaptionStyle,
  ListTopicDto,
  MakeVideoDto,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';

export type Recording = { id: string; path: string; name: string };

export type Topic = Omit<ListTopicDto, 'pictures'> & {
  pictures?: (Recording | null)[];
};

// What the person edits. Nothing of it is saved until a video is made
export type Draft = Omit<
  MakeVideoDto,
  'recordingId' | 'voiceId' | 'pictures' | 'topics'
> & {
  recording: Recording | null;
  voice?: Recording | null;
  pictures?: (Recording | null)[];
  topics?: Topic[];
};

export type Script = Pick<
  Draft,
  'openings' | 'lines' | 'caption' | 'pictureIdea' | 'list' | 'topics' | 'topic'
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

// The list that is open is edited in the draft itself. Puts it back between the
// others and opens the one that was asked for
export const pickTopic = (draft: Draft, topic: number): Draft => {
  const topics = draft.topics!.map((other, index) =>
    index === draft.topic
      ? {
          lines: draft.lines,
          caption: draft.caption,
          list: draft.list!,
          pictures: draft.pictures,
        }
      : other
  );
  return { ...draft, pictures: undefined, ...topics[topic], topics, topic };
};

// The caption belongs to the post and not to the video, so changing it does
// not ask for a new video
export const sameVideo = (draft: Draft, project: VideoProject) =>
  draft.captionStyle === project.captionStyle &&
  draft.recording?.id === project.recording?.id &&
  draft.voice?.id === project.voice?.id &&
  isEqual(draft.list, project.list) &&
  draft.lines.every(
    (line, index) =>
      line === project.lines[index] &&
      draft.pictures?.[index]?.id === project.pictures?.[index]?.id
  );
