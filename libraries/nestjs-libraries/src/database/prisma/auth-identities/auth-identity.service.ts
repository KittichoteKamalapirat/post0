import { Injectable } from '@nestjs/common';
import { AuthIdentityRepository } from './auth-identity.repository';
import {
  AccountResolution,
  ExternalAccountCreation,
  ExternalIdentity,
  normalizeEmail,
} from './external-identity';

@Injectable()
export class AuthIdentityService {
  constructor(private readonly repository: AuthIdentityRepository) {}

  registerGuestLocal(guestUserId: string, email: string, password: string, activated: boolean) {
    return this.repository.registerGuestLocal(guestUserId, normalizeEmail(email), password, activated);
  }

  claimGuestForUser(guestUserId: string, targetUserId: string) {
    return this.repository.claimGuestForUser(guestUserId, targetUserId);
  }

  resolve(
    identity: ExternalIdentity,
    creation?: ExternalAccountCreation
  ): Promise<AccountResolution> {
    if (!identity.namespace.trim() || !identity.subject.trim()) {
      throw new Error('Invalid external identity');
    }

    return this.repository.resolve(
      {
        ...identity,
        namespace: identity.namespace.trim(),
        subject: identity.subject.trim(),
        email: identity.email
          ? {
              ...identity.email,
              address: normalizeEmail(identity.email.address),
            }
          : undefined,
      },
      creation
    );
  }

  async claimGuest(identity: ExternalIdentity, guestUserId: string, creation?: ExternalAccountCreation) {
    if (!identity.namespace.trim() || !identity.subject.trim()) {
      throw new Error('Invalid external identity');
    }
    return this.repository.claimGuest({
      ...identity,
      namespace: identity.namespace.trim(),
      subject: identity.subject.trim(),
      email: identity.email
        ? { ...identity.email, address: normalizeEmail(identity.email.address) }
        : undefined,
    }, guestUserId, creation);
  }
}
