import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CommentReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  integration: string;

  // it becomes a part of an address at the platform
  @IsString()
  @MaxLength(200)
  @Matches(/^[\w-]+$/, { message: 'This comment cannot be answered' })
  comment: string;

  @IsString()
  @MaxLength(10000)
  @Matches(/\S/, { message: 'Write a reply first' })
  message: string;
}
