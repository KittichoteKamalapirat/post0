import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

// A first line is said in about three seconds
export const HOOK_LENGTH = 200;

// What a first line does, to see which ones work for a channel
export const HOOK_KINDS = ['question', 'howTo', 'news', 'statement'] as const;
export type HookKind = (typeof HOOK_KINDS)[number];

// How a score is held against the real views. Post0's rules of thumb, and the
// page says so
export const HOOK_RULES = {
  // a newer post is still collecting its views
  days: 7,
  // with fewer posts than this, "usual" means nothing yet
  postsForUsual: 5,
  postsToLearn: 10,
  postsOfAKind: 3,
  // times the usual views
  works: 1.5,
  fails: 0.6,
  highScore: 60,
};

export class HookTestDto {
  @IsString()
  @MaxLength(HOOK_LENGTH)
  @Matches(/\S/, { message: 'Type the first line of your video' })
  line: string;
}

export class HookPostsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  posts: string[];
}
