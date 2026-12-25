import { IsIn } from 'class-validator';

export const heardFromSources = [
  'google',
  'chatgpt',
  'claude',
  'tiktok',
  'instagram',
  'youtube',
  'x',
  'reddit',
  'app_store',
  'directory',
  'friend',
  'message',
  'other',
] as const;

export type HeardFromSource = (typeof heardFromSources)[number];

export class HeardFromDto {
  @IsIn(heardFromSources)
  source: HeardFromSource;
}
