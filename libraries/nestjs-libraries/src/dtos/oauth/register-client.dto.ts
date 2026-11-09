import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDefined,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * RFC 7591 client metadata accepted by POST /oauth/register.
 * Redirect URIs are validated in OAuthService.registerDynamicClient.
 */
export class RegisterClientDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  @IsDefined()
  redirect_uris: string[];

  @IsString()
  @IsOptional()
  @MaxLength(200)
  client_name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  client_uri?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  logo_uri?: string;

  @IsString()
  @IsOptional()
  token_endpoint_auth_method?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  grant_types?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  response_types?: string[];

  @IsString()
  @IsOptional()
  @MaxLength(200)
  scope?: string;
}
