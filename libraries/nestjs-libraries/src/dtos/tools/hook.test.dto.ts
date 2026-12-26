import { IsString, Matches, MaxLength } from 'class-validator';

// A first line is said in about three seconds
export const HOOK_LENGTH = 200;

export class HookTestDto {
  @IsString()
  @MaxLength(HOOK_LENGTH)
  @Matches(/\S/, { message: 'Type the first line of your video' })
  line: string;
}
