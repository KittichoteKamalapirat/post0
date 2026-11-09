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
const isCodeGrant = (o: TokenExchangeDto) => o.grant_type !== 'refresh_token';

export class TokenExchangeDto {
  @IsString()
  @IsDefined()
  grant_type: string;

  // The refresh_token grant sends refresh_token instead
  @IsString()
  @IsDefined()
  @ValidateIf(isCodeGrant)
  code: string;

  @IsString()
  @IsOptional()
  refresh_token?: string;

  // Optional here because client_secret_basic clients send the id and secret
  // in the Authorization header; the controller merges the two sources and
  // the service rejects a request that ends up without a client_id
  @IsString()
  @IsOptional()
  client_id?: string;

  // Optional to allow PKCE-only public clients (dynamic registration,
  // HubSpot); the service still enforces it for confidential clients
  @IsString()
  @IsOptional()
  client_secret?: string;

  // Post0: every authorization code is bound to PKCE, its redirect_uri and
  // an MCP resource, so the code grant must send all three
  @ValidateIf(isCodeGrant)
  @IsString()
  @IsDefined()
  @MinLength(43)
  @MaxLength(128)
  @Matches(pkceValue)
  code_verifier: string;

  @ValidateIf(isCodeGrant)
  @IsString()
  @IsDefined()
  redirect_uri: string;

  @ValidateIf(isCodeGrant)
  @IsString()
  @IsDefined()
  resource: string;

  @IsString()
  @IsOptional()
  scope?: string;
}
