import { Transform } from 'class-transformer';
import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const AGENT_RUN_DAYS = 30;
export const AGENT_NOTE_LENGTH = 280;

export class AgentNoteDto {
  @IsInt()
  @Min(1)
  @Max(AGENT_RUN_DAYS)
  day: number;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(AGENT_NOTE_LENGTH)
  text: string;
}
