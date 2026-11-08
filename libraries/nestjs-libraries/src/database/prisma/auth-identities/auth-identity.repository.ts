import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { PrismaService } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { makeId } from '@gitroom/nestjs-libraries/services/make.is';
import {
  AccountResolution,
  ExternalAccountCreation,
  ExternalIdentity,
} from './external-identity';

const transactionAttempts = 3;

@Injectable()
export class AuthIdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async registerGuestLocal(guestUserId: string, email: string, password: string, activated: boolean) {
    return this.prisma.$transaction(async (transaction) => {
      const guest = await transaction.user.findUnique({
        where: { id: guestUserId },
        include: { organizations: { include: { organization: true } } },
      });
      const membership = guest?.organizations.find((item) => item.organization.post0Guest);
      if (!guest?.post0Guest || !membership) throw new Error('Guest session is no longer available');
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
      const guest = await transaction.user.findUnique({
        where: { id: guestUserId },
        include: { organizations: { include: { organization: true } } },
      });
      const membership = guest?.organizations.find((item) => item.organization.post0Guest);
      const target = await transaction.user.findUnique({ where: { id: targetUserId } });
      if (!guest?.post0Guest || !membership || !target || target.post0Guest) {
        throw new Error('Guest workspace cannot be claimed');
      }
      await transaction.userOrganization.upsert({
        where: { userId_organizationId: {
          userId: targetUserId, organizationId: membership.organizationId,
        } },
        create: { userId: targetUserId, organizationId: membership.organizationId, role: 'SUPERADMIN' },
        update: { role: 'SUPERADMIN', disabled: false },
      });
      await transaction.post0Batch.updateMany({
        where: { organizationId: membership.organizationId, userId: guestUserId },
        data: { userId: targetUserId },
      });
      await transaction.post0Account.updateMany({
        where: { organizationId: membership.organizationId, payerUserId: guestUserId },
        data: { payerUserId: targetUserId },
      });
      await transaction.userOrganization.delete({ where: { id: membership.id } });
      await transaction.user.update({ where: { id: guestUserId }, data: { post0Guest: false } });
      await transaction.organization.update({
        where: { id: membership.organizationId }, data: { post0Guest: false },
      });
      return membership.organizationId;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async claimGuest(identity: ExternalIdentity, guestUserId: string) {
    for (let attempt = 0; attempt < transactionAttempts; attempt++) {
      try {
        return await this.claimGuestInTransaction(identity, guestUserId);
      } catch (error) {
        if (!this.isRetryableConflict(error) || attempt === transactionAttempts - 1) throw error;
      }
    }
    throw new Error('Unable to claim guest workspace');
  }

  private claimGuestInTransaction(identity: ExternalIdentity, guestUserId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const guest = await transaction.user.findUnique({
        where: { id: guestUserId },
        include: { organizations: { include: { organization: true } } },
      });
      const guestOrganization = guest?.organizations.find((membership) => membership.organization.post0Guest);
      if (!guest?.post0Guest || !guestOrganization) {
        throw new Error('Guest session is no longer available');
      }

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
        await transaction.userOrganization.upsert({
          where: { userId_organizationId: {
            userId: user.id,
            organizationId: guestOrganization.organizationId,
          } },
          create: {
            userId: user.id,
            organizationId: guestOrganization.organizationId,
            role: 'SUPERADMIN',
          },
          update: { role: 'SUPERADMIN', disabled: false },
        });
        await transaction.post0Batch.updateMany({
          where: { organizationId: guestOrganization.organizationId, userId: guestUserId },
          data: { userId: user.id },
        });
        await transaction.post0Account.updateMany({
          where: { organizationId: guestOrganization.organizationId, payerUserId: guestUserId },
          data: { payerUserId: user.id },
        });
        await transaction.userOrganization.delete({ where: { id: guestOrganization.id } });
        await transaction.user.update({ where: { id: guestUserId }, data: { post0Guest: false } });
      }
      await transaction.organization.update({
        where: { id: guestOrganization.organizationId },
        data: { post0Guest: false },
      });
      return { user, created: !existingIdentity && !existingEmailUser,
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
            apiKey: AuthService.fixedEncryption(makeId(20)),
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
