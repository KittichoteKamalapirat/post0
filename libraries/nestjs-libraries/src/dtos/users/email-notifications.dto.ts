import { IsBoolean, IsOptional } from 'class-validator';

export class EmailNotificationsDto {
  @IsBoolean()
  sendSuccessEmails: boolean;

  @IsBoolean()
  sendFailureEmails: boolean;

  @IsBoolean()
  sendStreakEmails: boolean;

  // left out by a page loaded before there was such a switch
  @IsOptional()
  @IsBoolean()
  sendWeeklyScoreEmails?: boolean;

  @IsOptional()
  @IsBoolean()
  sendMilestoneEmails?: boolean;

  @IsOptional()
  @IsBoolean()
  sendWeeklyResultEmails?: boolean;
}

