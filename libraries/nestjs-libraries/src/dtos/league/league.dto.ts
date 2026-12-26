import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export const LEAGUE_NAME_LENGTH = 24;

// Control characters, zero-width spaces and marks that turn the writing
// direction around would let a name look empty or like somebody else's
const HIDDEN =
  /[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu;

export class JoinLeagueDto {
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim()
      : value
  )
  @IsString()
  @MinLength(2, { message: 'Pick a name of at least 2 letters' })
  @MaxLength(LEAGUE_NAME_LENGTH)
  name: string;
}
