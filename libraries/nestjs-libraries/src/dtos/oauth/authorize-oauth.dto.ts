import {
  IsDefined,
  IsEmail,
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

export class AuthorizeSelfHostedDto {
  @IsString()
  @IsDefined()
  client_id: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  redirect_uri?: string;

  @IsString()
  @IsOptional()
  code_challenge?: string;

  // Not validated with IsIn, same as ApproveOAuthDto
  @IsString()
  @IsOptional()
  code_challenge_method?: string;

  @IsString()
  @IsOptional()
  resource?: string;

  // The instance as the person knows it: its address, its backend address or
  // the MCP URL from Settings > Agents (resolved in McpRelayService)
  @IsString()
  @IsDefined()
  @MaxLength(2048)
  instance_url: string;

  // Optional because the MCP URL from Settings > Agents carries the key
  @IsString()
  @IsOptional()
  @MaxLength(512)
  api_key?: string;

  // Required (in the controller) for clients that read the email from
  // userinfo, like ChatGPT
  @IsEmail()
  @IsOptional()
  email?: string;
}
