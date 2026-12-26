import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const VIDEO_FORMATS = [
  'hook',
  'compare',
  'tips',
  'feature',
  'comment',
  'ai',
] as const;
export type VideoFormat = (typeof VIDEO_FORMATS)[number];
export const CAPTION_STYLES = ['box', 'yellow', 'shadow'] as const;
export type CaptionStyle = (typeof CAPTION_STYLES)[number];

// One line on screen for each scene of the video
export const VIDEO_LINES = 4;
export const VIDEO_LINE_LENGTH = 90;
export const IDEA_LENGTH = 500;

// The colours of a format. One with "before" opens on the old way in that
// colour, and the app covers the lower half of it when it "arrives", in seconds.
// Without "arrives" the app is there from the start. "steps" numbers the lines
// over the app, and "comment" shows the opening as a comment of a viewer.
// "picture" opens on a picture that fills the screen, before the app.
// "slides" makes a picture of each line instead of a video
export const FORMAT_LOOKS: Record<
  VideoFormat,
  {
    background: string;
    before?: string;
    arrives?: number;
    steps?: boolean;
    comment?: boolean;
    picture?: boolean;
    slides?: boolean;
  }
> = {
  hook: { background: '#e8b04a', arrives: 0.35 },
  compare: { background: '#9cc4e4', before: '#59636b', arrives: 0.9 },
  tips: { background: '#e8a196', slides: true },
  feature: { background: '#93c07c', steps: true },
  comment: { background: '#b7a3de', arrives: 1.1, comment: true },
  ai: { background: '#8fb7d6', picture: true },
};

// What the renderer makes and the free preview imitates: the opening, the start
// and the end of the recording, the ending
export const OPENING_SECONDS = 3;
export const ENDING_SECONDS = 2.5;
// the frame that becomes the cover, once the app has slid in
export const COVER_SECONDS = 2;
const SCENE_SECONDS = 5;
const MIN_SCENE_SECONDS = 2.5;
// a longer recording shows its start and its end at this speed
const MAX_SPEED = 2;

export const LONGEST_VIDEO =
  OPENING_SECONDS + SCENE_SECONDS * 2 + ENDING_SECONDS;

// How each half of the recording is played. A short one keeps its own speed
// and holds its last frame if the line still needs time to be read
export const recordingHalves = (length: number) => {
  const half = length / 2;
  const speed = Math.min(MAX_SPEED, Math.max(1, half / SCENE_SECONDS));
  const seconds = Math.min(
    SCENE_SECONDS,
    Math.max(MIN_SCENE_SECONDS, half / speed)
  );
  const used = Math.min(half, seconds * speed);
  return { speed, seconds, used, starts: [0, length - used] };
};

// The renderer has no colour emojis, they would come out as white shapes. A
// joiner only goes with its emoji, other scripts need it between letters
export const withoutEmojis = (text: string) =>
  text.replace(
    /(?:(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\ufe0f|\u200d|\p{Emoji_Modifier})*|\ufe0f|\u20e3/gu,
    ''
  );

export class WriteScriptDto {
  @IsIn(VIDEO_FORMATS)
  format: VideoFormat;

  @IsString()
  @MinLength(3)
  @MaxLength(IDEA_LENGTH)
  idea: string;
}

export class MakePictureDto {
  @IsString()
  @MinLength(3)
  @MaxLength(IDEA_LENGTH)
  idea: string;
}

export class MakeVideoDto extends WriteScriptDto {
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((p) => (typeof p === 'string' ? withoutEmojis(p) : p))
      : value
  )
  @IsArray()
  @ArrayMinSize(VIDEO_LINES)
  @ArrayMaxSize(VIDEO_LINES)
  @IsString({ each: true })
  @MaxLength(VIDEO_LINE_LENGTH, { each: true })
  @Matches(/\S/, { each: true, message: 'Every scene needs a line' })
  lines: string[];

  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(VIDEO_LINE_LENGTH, { each: true })
  openings: string[];

  @IsString()
  @MaxLength(2000)
  caption: string;

  @IsIn(CAPTION_STYLES)
  captionStyle: CaptionStyle;

  @ValidateIf(({ format }) => !FORMAT_LOOKS[format as VideoFormat]?.slides)
  @IsString()
  @MaxLength(100)
  recordingId?: string;

  // the sound of the person reading the lines
  @IsOptional()
  @IsString()
  @MaxLength(100)
  voiceId?: string;

  // the picture of each slide, empty for a slide with only words, or the one
  // of the opening
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(VIDEO_LINES)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  pictures?: string[];

  // what the picture of the opening shows
  @IsOptional()
  @IsString()
  @MaxLength(IDEA_LENGTH)
  pictureIdea?: string;
}
