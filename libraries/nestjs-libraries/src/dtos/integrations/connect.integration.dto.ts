import { IsBoolean, IsDefined, IsOptional, IsString } from 'class-validator';

export class ConnectIntegrationDto {
  @IsString()
  @IsDefined()
  state: string;

  @IsString()
  @IsDefined()
  code: string;

  @IsString()
  @IsDefined()
  timezone: string;

  @IsString()
  @IsOptional()
  refresh?: string;

  // The visitor read where the channel goes and agreed (another browser than
  // the one that asked for the connection)
  @IsBoolean()
  @IsOptional()
  confirmed?: boolean;
}
