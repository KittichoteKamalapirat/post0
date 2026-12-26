import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

// A minute of talking is about 150 words
export const VIDEO_WORDS_LENGTH = 3000;
export const VIDEO_WORDS_MIN_LENGTH = 20;
export const FORMAT_IDEA_LENGTH = 500;

export class FormatBreakdownDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(VIDEO_WORDS_MIN_LENGTH, {
    message: 'Paste what the video says, at least a sentence',
  })
  @MaxLength(VIDEO_WORDS_LENGTH)
  words: string;

  @IsString()
  @MaxLength(FORMAT_IDEA_LENGTH)
  @Matches(/\S/, { message: 'Say what your own video is about' })
  idea: string;
}
