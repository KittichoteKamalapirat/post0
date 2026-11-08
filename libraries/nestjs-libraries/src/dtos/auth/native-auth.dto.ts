import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const nativeAuthProviders = ['GOOGLE', 'APPLE'] as const;

export type NativeAuthProvider = (typeof nativeAuthProviders)[number];

export class NativeAuthDto {
  @IsIn(nativeAuthProviders)
  provider: NativeAuthProvider;

  @IsString()
  @IsNotEmpty()
  @MaxLength(16_384)
  identityToken: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  nonce?: string;
}
