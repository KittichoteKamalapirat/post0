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

export class SaveListenerDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Matches(SAVABLE, { message: NOT_SAVABLE })
  @Transform(({ value }) => trim(value))
  name: string;

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  @Matches(SAVABLE, { message: NOT_SAVABLE })
  @Transform(({ value }) => trim(value))
  description: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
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
