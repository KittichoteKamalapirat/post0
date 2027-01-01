import {
  PrismaRepository,
  PrismaTransaction,
} from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { Role } from '@prisma/client';
import { AuthService } from '@post0/helpers/auth/auth.service';
import { UserDetailDto } from '@post0/nestjs-libraries/dtos/users/user.details.dto';
import { EmailNotificationsDto } from '@post0/nestjs-libraries/dtos/users/email-notifications.dto';
import { TimezoneDto } from '@post0/nestjs-libraries/dtos/users/timezone.dto';
import { makeId } from '@post0/nestjs-libraries/services/make.is';

@Injectable()
export class UsersRepository {
  constructor(
    private _user: PrismaRepository<'user'>,
    private _authIdentity: PrismaRepository<'authIdentity'>,
    private _transaction: PrismaTransaction
  ) {}

  async switchUserCredentials(currentUserId: string, targetUserId: string) {
    const current = await this._user.model.user.findUnique({
      where: { id: currentUserId },
    });
    const target = await this._user.model.user.findUnique({
      where: { id: targetUserId },
    });

    if (!current || !target) {
      throw new Error('User not found');
    }

    const currentCredentials = {
      email: current.email,
      password: current.password,
      account: current.account,
      connectedAccount: current.connectedAccount,
      activated: current.activated,
    };
    const targetCredentials = {
      email: target.email,
      password: target.password,
      account: target.account,
      connectedAccount: target.connectedAccount,
      activated: target.activated,
    };

    // Post0 keeps external sign-ins (Google, Apple, ...) in AuthIdentity, so
    // they move with the login: collect both sets before swapping.
    const [currentIdentities, targetIdentities] = await Promise.all([
      this._authIdentity.model.authIdentity.findMany({
        where: { userId: current.id },
        select: { id: true },
      }),
      this._authIdentity.model.authIdentity.findMany({
        where: { userId: target.id },
        select: { id: true },
      }),
    ]);

    // email is unique and checked per-statement, so park the current user on
    // a throwaway email first, then fill each freed slot
    await this._transaction.model.$transaction([
      this._user.model.user.update({
        where: { id: current.id },
        data: { email: `switch-${makeId(10)}-${current.email}` },
      }),
      this._user.model.user.update({
        where: { id: target.id },
        data: currentCredentials,
      }),
      this._user.model.user.update({
        where: { id: current.id },
        data: targetCredentials,
      }),
      this._authIdentity.model.authIdentity.updateMany({
        where: { id: { in: currentIdentities.map((p: { id: string }) => p.id) } },
        data: { userId: target.id },
      }),
      this._authIdentity.model.authIdentity.updateMany({
        where: { id: { in: targetIdentities.map((p: { id: string }) => p.id) } },
        data: { userId: current.id },
      }),
    ]);

    return {
      kept: { id: current.id, email: targetCredentials.email },
      switched: { id: target.id, email: currentCredentials.email },
    };
  }

  getImpersonateUser(name: string) {
    return this._user.model.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          {
            name: {
              contains: name,
            },
          },
          {
            email: {
              contains: name,
            },
          },
          {
            id: {
              contains: name,
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
      take: 10,
    });
  }

  getUserById(id: string) {
    return this._user.model.user.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });
  }

  getUserByEmail(email: string) {
    return this._user.model.user.findUnique({
      where: {
        email: email.trim().toLowerCase(),
      },
      include: {
        picture: {
          select: {
            id: true,
            path: true,
          },
        },
      },
    });
  }

  getUserWithActiveSubscriptionByEmail(email: string, excludeUserId: string) {
    return this._user.model.user.findFirst({
      where: {
        email,
        id: { not: excludeUserId },
        deletedAt: null,
        organizations: {
          some: {
            role: Role.SUPERADMIN,
            organization: {
              subscription: { is: { deletedAt: null } },
            },
          },
        },
      },
      select: { id: true, email: true },
    });
  }

  activateUser(id: string) {
    return this._user.model.user.update({
      where: {
        id,
      },
      data: {
        activated: true,
        emailVerifiedAt: new Date(),
      },
    });
  }

  getAppleIdentity(userId: string) {
    return this._authIdentity.model.authIdentity.findFirst({
      where: { userId, provider: 'APPLE' },
      select: { subject: true },
    });
  }

  async deleteAccount(userId: string) {
    const user = await this._user.model.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user || user.deletedAt) {
      return;
    }

    const hash = (value: string) =>
      createHash('md5').update(value).digest('hex');

    // Hash the identifying fields instead of removing the row; the random
    // suffix keeps the unique email free if the same email is deleted more
    // than once. Post0: also drop the external sign-in identities so the
    // Google / Apple account can sign up again as a new user.
    const [, deleted] = await this._transaction.model.$transaction([
      this._authIdentity.model.authIdentity.deleteMany({
        where: {
          userId,
        },
      }),
      this._user.model.user.update({
        where: {
          id: userId,
        },
        data: {
          email: `deleted_${hash(user.email.toLowerCase())}_${makeId(5)}`,
          password: null,
          activated: false,
          oauthAuthorizations: { deleteMany: {} },
          launchpadVotes: { deleteMany: {} },
          name: user.name ? hash(user.name) : null,
          lastName: user.lastName ? hash(user.lastName) : null,
          bio: null,
          ip: null,
          agent: null,
          account: null,
          pictureId: null,
          deletedAt: new Date(),
        },
      }),
    ]);
    return deleted;
  }

  async updatePassword(id: string, password: string) {
    const result = await this._user.model.user.updateMany({
      where: {
        id,
        password: { not: null },
      },
      data: {
        password: AuthService.hashPassword(password),
        // A new password signs out every session, and reset link, before it
        sessionsValidAfter: new Date(),
      },
    });
    return result.count === 1;
  }

  changeAudienceSize(userId: string, audience: number) {
    return this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        audience,
      },
    });
  }

  async getPersonal(userId: string) {
    const user = await this._user.model.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        name: true,
        bio: true,
        picture: {
          select: {
            id: true,
            path: true,
          },
        },
      },
    });

    return user;
  }

  async changePersonal(userId: string, body: UserDetailDto) {
    await this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        name: body.fullname,
        bio: body.bio,
        picture: body.picture
          ? {
              connect: {
                id: body.picture.id,
              },
            }
          : {
              disconnect: true,
            },
      },
    });
  }

  async getEmailNotifications(userId: string) {
    return this._user.model.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        sendSuccessEmails: true,
        sendFailureEmails: true,
        sendStreakEmails: true,
        sendWeeklyScoreEmails: true,
        sendMilestoneEmails: true,
        sendWeeklyResultEmails: true,
      },
    });
  }

  async updateEmailNotifications(userId: string, body: EmailNotificationsDto) {
    await this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        sendSuccessEmails: body.sendSuccessEmails,
        sendFailureEmails: body.sendFailureEmails,
        sendStreakEmails: body.sendStreakEmails,
        sendWeeklyScoreEmails: body.sendWeeklyScoreEmails,
        sendMilestoneEmails: body.sendMilestoneEmails,
        sendWeeklyResultEmails: body.sendWeeklyResultEmails,
      },
    });
  }

  async updateTimezone(userId: string, body: TimezoneDto) {
    await this._user.model.user.update({
      where: {
        id: userId,
      },
      data: {
        timezoneName: body.timezoneName || null,
      },
      select: {
        id: true,
      },
    });
  }
}
