import { IsString, MaxLength, MinLength } from 'class-validator';

export class GradeAccountDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  integration: string;
}
