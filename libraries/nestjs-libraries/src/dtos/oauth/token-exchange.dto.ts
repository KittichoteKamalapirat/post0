import {
  IsDefined,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const pkceValue = /^[A-Za-z0-9\-._~]+$/;

export class TokenExchangeDto {
  @IsString()
  @IsDefined()
  grant_type: string;

  @IsString()
  @IsDefined()
  code: string;

  @IsString()
  @IsOptional()
  client_id?: string;

  @IsString()
  @IsOptional()
  client_secret?: string;

  @IsString()
  @IsDefined()
  @MinLength(43)
  @MaxLength(128)
  @Matches(pkceValue)
  code_verifier: string;

  @IsString()
  @IsDefined()
  redirect_uri: string;

  // RFC 8707: optional here; when sent it must match the authorization
  @IsString()
  @IsOptional()
  resource?: string;

  @IsString()
  @IsOptional()
  scope?: string;
}
