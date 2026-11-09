import {
  IsDefined,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const pkceValue = /^[A-Za-z0-9\-._~]+$/;

export class AuthorizeOAuthQueryDto {
  @IsString()
  @IsDefined()
  client_id: string;

  @IsString()
  @IsDefined()
  @IsIn(['code'])
  response_type: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsDefined()
  redirect_uri: string;

  @IsString()
  @IsDefined()
  @MinLength(43)
  @MaxLength(128)
  @Matches(pkceValue)
  code_challenge: string;

  @IsString()
  @IsDefined()
  @IsIn(['S256'])
  code_challenge_method: 'S256';

  // RFC 8707. Required for pre-registered apps, defaulted for DCR clients
  @IsString()
  @IsOptional()
  resource?: string;

  @IsString()
  @IsOptional()
  scope?: string;
}

export class ApproveOAuthDto {
  @IsString()
  @IsDefined()
  client_id: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsDefined()
  redirect_uri: string;

  @IsString()
  @IsDefined()
  @MinLength(43)
  @MaxLength(128)
  @Matches(pkceValue)
  code_challenge: string;

  @IsString()
  @IsDefined()
  @IsIn(['S256'])
  code_challenge_method: 'S256';

  // RFC 8707. Required for pre-registered apps, defaulted for DCR clients
  @IsString()
  @IsOptional()
  resource?: string;

  @IsString()
  @IsOptional()
  scope?: string;

  @IsString()
  @IsDefined()
  @IsIn(['approve', 'deny'])
  action: 'approve' | 'deny';
}
