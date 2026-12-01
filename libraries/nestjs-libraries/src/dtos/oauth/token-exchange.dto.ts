import {
  IsDefined,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

const pkceValue = /^[A-Za-z0-9\-._~]+$/;

export class TokenExchangeDto {
  @IsString()
  @IsDefined()
  grant_type: string;

  // authorization_code grant: code, code_verifier and redirect_uri
  @IsString()
  @ValidateIf((body) => body.grant_type === 'authorization_code')
  @IsDefined()
  code?: string;

  // refresh_token grant
  @IsString()
  @ValidateIf((body) => body.grant_type === 'refresh_token')
  @IsDefined()
  refresh_token?: string;

  @IsString()
  @IsOptional()
  client_id?: string;

  @IsString()
  @IsOptional()
  client_secret?: string;

  @IsString()
  @ValidateIf((body) => body.grant_type === 'authorization_code')
  @IsDefined()
  @MinLength(43)
  @MaxLength(128)
  @Matches(pkceValue)
  code_verifier?: string;

  @IsString()
  @ValidateIf((body) => body.grant_type === 'authorization_code')
  @IsDefined()
  redirect_uri?: string;

  // RFC 8707: optional here; when sent it must match the authorization
  @IsString()
  @IsOptional()
  resource?: string;

  @IsString()
  @IsOptional()
  scope?: string;
}
