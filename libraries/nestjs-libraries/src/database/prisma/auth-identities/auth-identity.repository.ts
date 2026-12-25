import { Injectable } from '@nestjs/common';
import { Prisma, UserOrganization } from '@prisma/client';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';
import { isWorkspaceEmpty } from '../organizations/workspace-content';
import {
  AccountResolution,
  ExternalAccountCreation,
  ExternalIdentity,
} from './external-identity';

const transactionAttempts = 3;

@Injectable()
export class AuthIdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  private async guestMembership(transaction: Prisma.TransactionClient, guestUserId: string) {
    const membership = await transaction.userOrganization.findFirst({
      where: {
        userId: guestUserId,
        disabled: false,
        role: 'SUPERADMIN',
        user: { post0Guest: true, deletedAt: null },
        organization: { post0Guest: true, deletedAt: null },
      },
    });
    if (!membership) throw new Error('Guest session is no longer available');
    return membership;
  }

  async registerGuestLocal(guestUserId: string, email: string, password: string, activated: boolean) {
    return this.prisma.$transaction(async (transaction) => {
      const membership = await this.guestMembership(transaction, guestUserId);
      const user = await transaction.user.update({
        where: { id: guestUserId, post0Guest: true },
        data: { email, password, activated, post0Guest: false },
      });
      await transaction.organization.update({
        where: { id: membership.organizationId }, data: { post0Guest: false },
      });
      return { user, organizationId: membership.organizationId };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async claimGuestForUser(guestUserId: string, targetUserId: string) {
    if (guestUserId === targetUserId) throw new Error('Cannot merge a guest with itself');
    return this.prisma.$transaction(async (transaction) => {
      const membership = await this.guestMembership(transaction, guestUserId);
      const target = await transaction.user.findUnique({ where: { id: targetUserId } });
      if (!target || target.post0Guest || target.deletedAt) {
        throw new Error('Guest workspace cannot be claimed');
      }
      return this.transferGuest(transaction, membership, targetUserId);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  private async transferGuest(
    transaction: Prisma.TransactionClient,
    { id, organizationId, userId }: UserOrganization,
    targetUserId: string
  ) {
    const existing = await transaction.userOrganization.findFirst({
      where: {
        userId: targetUserId,
        disabled: false,
        organization: { deletedAt: null, post0Guest: false },
      },
      select: { organizationId: true },
    });
    const discard = !!existing && await isWorkspaceEmpty(transaction, organizationId);
    const deletedAt = new Date();
    if (!discard) {
      await transaction.userOrganization.upsert({
        where: { userId_organizationId: { userId: targetUserId, organizationId } },
        create: { userId: targetUserId, organizationId, role: 'SUPERADMIN' },
        update: { role: 'SUPERADMIN', disabled: false },
      });
      await transaction.post0Batch.updateMany({
        where: { organizationId, userId },
        data: { userId: targetUserId },
      });
      await transaction.post0Account.updateMany({
        where: { organizationId, payerUserId: userId },
        data: { payerUserId: targetUserId },
      });
    }
    await transaction.userOrganization.delete({ where: { id } });
    await transaction.user.update({
      where: { id: userId, post0Guest: true },
      data: { post0Guest: false, ...(discard && { deletedAt }) },
      select: { id: true },
    });
    await transaction.organization.update({
      where: { id: organizationId, post0Guest: true, deletedAt: null },
      data: discard
        ? { post0Guest: false, deletedAt, apiKey: null }
        : { post0Guest: false, claimedGuestById: targetUserId },
      select: { id: true },
    });
    return discard ? undefined : organizationId;
  }

  async claimGuest(identity: ExternalIdentity, guestUserId: string, creation?: ExternalAccountCreation) {
    for (let attempt = 0; attempt < transactionAttempts; attempt++) {
      try {
        return await this.claimGuestInTransaction(identity, guestUserId, creation);
      } catch (error) {
        if (!this.isRetryableConflict(error) || attempt === transactionAttempts - 1) throw error;
      }
    }
    throw new Error('Unable to claim guest workspace');
  }

  private claimGuestInTransaction(identity: ExternalIdentity, guestUserId: string, creation?: ExternalAccountCreation) {
    return this.prisma.$transaction(async (transaction) => {
      const guestOrganization = await this.guestMembership(transaction, guestUserId);
      const existingIdentity = await transaction.authIdentity.findUnique({
        where: { provider_namespace_subject: {
          provider: identity.provider,
          namespace: identity.namespace,
          subject: identity.subject,
        } },
        include: { user: true },
      });
      const email = identity.email?.address;
      const existingEmailUser = email
        ? await transaction.user.findUnique({ where: { email } })
        : null;
      if (existingIdentity && existingEmailUser && existingIdentity.userId !== existingEmailUser.id) {
        throw new Error('Identity email conflicts with an existing account');
      }

      let user = existingIdentity?.user ?? existingEmailUser;
      if (user?.post0Guest || user?.deletedAt) throw new Error('Guest workspace cannot be claimed');
      if (!existingIdentity && existingEmailUser &&
          (identity.email?.authority !== 'authoritative' || !existingEmailUser.emailVerifiedAt)) {
        throw new Error('Account ownership proof is required');
      }
      if (!user) {
        if (!email) throw new Error('An email address is required to save this workspace');
        user = await transaction.user.update({
          where: { id: guestUserId, post0Guest: true },
          data: {
            email,
            ...(creation && { ip: creation.ip, agent: creation.userAgent }),
            emailVerifiedAt: identity.email?.authority === 'authoritative' ? new Date() : null,
            post0Guest: false,
            authIdentities: { create: {
              provider: identity.provider,
              namespace: identity.namespace,
              subject: identity.subject,
            } },
          },
        });
      } else {
        if (!existingIdentity) {
          await transaction.authIdentity.create({ data: {
            userId: user.id,
            provider: identity.provider,
            namespace: identity.namespace,
            subject: identity.subject,
          } });
        }
        const organizationId = await this.transferGuest(transaction, guestOrganization, user.id);
        return { user, created: false, organizationId };
      }
      await transaction.organization.update({
        where: { id: guestOrganization.organizationId },
        data: {
          post0Guest: false,
          ...(creation && { name: creation.company, allowTrial: true, isTrailing: true }),
        },
      });
      return { user, created: true,
        organizationId: guestOrganization.organizationId };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 10_000,
    });
  }

  async resolve(
    identity: ExternalIdentity,
    creation?: ExternalAccountCreation
  ): Promise<AccountResolution> {
    for (let attempt = 0; attempt < transactionAttempts; attempt++) {
      try {
        return await this.resolveInTransaction(identity, creation);
      } catch (error) {
        if (!this.isRetryableConflict(error)) {
          throw error;
        }

        const winner = await this.findIdentity(identity);
        if (winner) {
          return { outcome: 'authenticated', user: winner.user };
        }

        if (attempt === transactionAttempts - 1) {
          throw error;
        }
      }
    }

    throw new Error('Unable to resolve external identity');
  }

  private resolveInTransaction(
    identity: ExternalIdentity,
    creation?: ExternalAccountCreation
  ) {
    return this.prisma.$transaction(
      async (transaction) => {
        const existingIdentity = await transaction.authIdentity.findUnique({
          where: {
            provider_namespace_subject: {
              provider: identity.provider,
              namespace: identity.namespace,
              subject: identity.subject,
            },
          },
          include: { user: true },
        });

        if (existingIdentity) {
          return {
            outcome: 'authenticated' as const,
            user: existingIdentity.user,
          };
        }

        const email = identity.email?.address;
        const existingUser = email
          ? await transaction.user.findUnique({ where: { email } })
          : null;

        if (existingUser) {
          if (
            identity.email?.authority !== 'authoritative' ||
            !existingUser.emailVerifiedAt
          ) {
            return { outcome: 'proofRequired' as const };
          }

          await transaction.authIdentity.create({
            data: {
              userId: existingUser.id,
              provider: identity.provider,
              namespace: identity.namespace,
              subject: identity.subject,
            },
          });

          return { outcome: 'linked' as const, user: existingUser };
        }

        if (!creation || !email) {
          return { outcome: 'registrationRequired' as const };
        }

        const organization = await transaction.organization.create({
          data: {
            name: creation.company,
            apiKey: AuthService.fixedEncryption(makeSecureId(20)),
            allowTrial: true,
            isTrailing: true,
            users: {
              create: {
                role: 'SUPERADMIN',
                user: {
                  create: {
                    activated: true,
                    email,
                    emailVerifiedAt:
                      identity.email.authority === 'authoritative'
                        ? new Date()
                        : null,
                    password: null,
                    timezone: 0,
                    ip: creation.ip,
                    agent: creation.userAgent,
                    authIdentities: {
                      create: {
                        provider: identity.provider,
                        namespace: identity.namespace,
                        subject: identity.subject,
                      },
                    },
                  },
                },
              },
            },
          },
          select: {
            id: true,
            users: { select: { user: true } },
          },
        });

        return {
          outcome: 'created' as const,
          user: organization.users[0].user,
          organizationId: organization.id,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 10_000,
      }
    );
  }

  private findIdentity(identity: ExternalIdentity) {
    return this.prisma.authIdentity.findUnique({
      where: {
        provider_namespace_subject: {
          provider: identity.provider,
          namespace: identity.namespace,
          subject: identity.subject,
        },
      },
      include: { user: true },
    });
  }

  private isRetryableConflict(error: unknown) {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2002' || error.code === 'P2034')
    );
  }
}
