import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

// Every column written with AuthService.fixedEncryption. Authorization codes
// are left out: they expire within minutes.
export const ENCRYPTED_COLUMNS = {
  organization: ['apiKey'],
  thirdParty: ['apiKey'],
  integration: ['customInstanceDetails'],
  oAuthApp: ['clientSecret'],
  oAuthAuthorization: ['accessToken', 'refreshToken'],
  oAuthSelfHostedAuthorization: ['apiKey', 'accessToken'],
} as const;

export type EncryptedModel = keyof typeof ENCRYPTED_COLUMNS;

@Injectable()
export class SecretRotationRepository {
  constructor(private _prisma: PrismaRepository<EncryptedModel>) {}

  getPage(
    model: EncryptedModel,
    column: string,
    after?: string
  ): Promise<Array<{ id: string; updatedAt: Date | null; [key: string]: any }>> {
    return (this._prisma.model[model] as any).findMany({
      where: {
        // Also skips NULL
        [column]: { not: '' },
        ...(after ? { id: { gt: after } } : {}),
      },
      select: { id: true, updatedAt: true, [column]: true },
      orderBy: { id: 'asc' },
      take: 200,
    });
  }

  // Matches the old value too, so a token refreshed in the meantime is kept.
  // updatedAt stays as it was: guest cleanup reads it as the last activity.
  replace(
    model: EncryptedModel,
    column: string,
    row: { id: string; updatedAt: Date | null; [key: string]: any },
    value: string
  ): Promise<{ count: number }> {
    return (this._prisma.model[model] as any).updateMany({
      where: { id: row.id, [column]: row[column] },
      data: { [column]: value, updatedAt: row.updatedAt },
    });
  }
}
