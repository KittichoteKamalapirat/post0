import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

const trim = (value: unknown) =>
  typeof value === 'string' ? value.trim() : value;

// The database refuses a NUL and half of an emoji
const SAVABLE = /^[^\0\p{Surrogate}]*$/u;
const NOT_SAVABLE = '$property has a character that cannot be saved';

// The web form holds a person to the same numbers
export const LISTENER_LIMITS = {
  name: 100,
  descriptionMin: 10,
  description: 1000,
  questions: 5,
  question: 200,
};

export class SaveListenerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(LISTENER_LIMITS.name)
  @Matches(SAVABLE, { message: NOT_SAVABLE })
  @Transform(({ value }) => trim(value))
  name: string;

  @IsString()
  @MinLength(LISTENER_LIMITS.descriptionMin)
  @MaxLength(LISTENER_LIMITS.description)
  @Matches(SAVABLE, { message: NOT_SAVABLE })
  @Transform(({ value }) => trim(value))
  description: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LISTENER_LIMITS.questions)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(LISTENER_LIMITS.question, { each: true })
  @Matches(SAVABLE, { each: true, message: NOT_SAVABLE })
  @Transform(({ value }) => (Array.isArray(value) ? value.map(trim) : value))
  questions: string[];

  @IsBoolean()
  active: boolean;
}

export class GetMatchesDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Transform(({ value }) => parseInt(value, 10))
  page?: number = 1;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Matches(SAVABLE, { message: NOT_SAVABLE })
  listenerId?: string;
}

export class UpdateMatchDto {
  @IsOptional()
  @IsBoolean()
  used?: boolean;

  @IsOptional()
  @IsBoolean()
  dismissed?: boolean;
}
