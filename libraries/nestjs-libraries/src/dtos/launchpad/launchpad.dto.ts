import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  LAUNCHPAD_CATEGORIES,
  LAUNCHPAD_LENGTHS,
  LAUNCHPAD_PRICES,
  LaunchpadCategory,
  LaunchpadPrice,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';

// Control characters, zero-width spaces and marks that turn the writing
// direction around would let a text look empty or like another one
const HIDDEN =
  /[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu;

// An answer left empty counts as not given
const Line = () =>
  Transform(({ value }) =>
    typeof value === 'string'
      ? value.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim() || undefined
      : value
  );

const Paragraphs = () =>
  Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .split(/\r?\n/)
          .map((line) => line.replace(HIDDEN, ' ').trimEnd())
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim() || undefined
      : value
  );

const Link = (what: string) =>
  IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: `The ${what} must be a full address, like https://example.com` }
  );

export class LaunchProductDto {
  @Line()
  @IsString({ message: 'Add the link to your product' })
  @MaxLength(500)
  url: string;

  @Line()
  @IsString({ message: 'Add the name of your product' })
  @MaxLength(LAUNCHPAD_LENGTHS.name)
  name: string;

  @Line()
  @IsString({ message: 'Add a short line that says what it does' })
  @MaxLength(LAUNCHPAD_LENGTHS.tagline)
  tagline: string;

  @Paragraphs()
  @IsString({ message: 'Add a description' })
  @MinLength(20, { message: 'Say a little more in the description' })
  @MaxLength(LAUNCHPAD_LENGTHS.description)
  description: string;

  @IsOptional()
  @Line()
  @IsString()
  @MaxLength(2048)
  logo?: string;

  @IsOptional()
  @Line()
  @IsString()
  @MaxLength(2048)
  picture?: string;

  @ArrayMinSize(1, { message: 'Pick a category' })
  @ArrayMaxSize(LAUNCHPAD_LENGTHS.categories)
  @ArrayUnique()
  @IsIn(LAUNCHPAD_CATEGORIES, { each: true })
  categories: LaunchpadCategory[];

  @IsIn(Object.keys(LAUNCHPAD_PRICES), { message: 'Pick a price' })
  price: LaunchpadPrice;

  @IsOptional()
  @Line()
  @IsString()
  @MaxLength(LAUNCHPAD_LENGTHS.makerName)
  makerName?: string;

  // @name and a link to the profile are taken as well
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .trim()
          .replace(/^(https?:\/\/)?(www\.)?(x|twitter)\.com\//i, '')
          .replace(/^@/, '')
          .replace(/[/?].*$/, '') || undefined
      : value
  )
  @Matches(/^\w{1,15}$/, { message: 'Enter an X name, like @post0' })
  makerX?: string;

  @IsOptional()
  @Line()
  @Link('store link')
  @MaxLength(500)
  storeUrl?: string;

  @IsOptional()
  @Line()
  @Link('video link')
  @MaxLength(500)
  videoUrl?: string;

  @IsOptional()
  @Line()
  @IsString()
  @MaxLength(LAUNCHPAD_LENGTHS.offer)
  offer?: string;

  @IsOptional()
  @Paragraphs()
  @IsString()
  @MaxLength(LAUNCHPAD_LENGTHS.story)
  story?: string;
}

export class LaunchpadReadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  url: string;
}

export class LaunchpadWeekDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  week?: string;
}

export class ReviewLaunchDto {
  @IsOptional()
  @IsBoolean()
  hidden?: boolean;

  @IsOptional()
  @IsBoolean()
  now?: boolean;
}

export class LaunchpadPassDto {
  @IsString()
  @MinLength(20)
  @MaxLength(100)
  state: string;
}
