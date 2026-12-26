import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  SEO_MARKETS,
  type SeoMarket,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';

export const TREND_PERIODS = ['30', '90', '365'] as const;
export type TrendPeriod = (typeof TREND_PERIODS)[number];
export const NICHE_LENGTH = 80;

export const NICHE = /[\p{L}\p{M}\p{N}].*[\p{L}\p{M}\p{N}]/u;

export class RisingTopicsDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(NICHE_LENGTH)
  // Google Trends takes no word of one letter
  @Matches(NICHE, {
    message: 'Type what your videos are about, in a word or two',
  })
  niche: string;

  // the days that are looked at
  @IsIn(TREND_PERIODS)
  period: TrendPeriod;

  // left out, it is the whole world
  @IsOptional()
  @IsIn(Object.keys(SEO_MARKETS))
  market?: SeoMarket;
}
