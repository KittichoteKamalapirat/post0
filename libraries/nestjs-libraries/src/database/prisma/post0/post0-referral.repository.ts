import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@post0/nestjs-libraries/database/prisma/prisma.service';
import { makeSecureId } from '@post0/nestjs-libraries/services/make.secure.id';

// An invited workspace qualifies once it has published a post, so an empty
// sign-up earns nobody anything.
const published: Prisma.OrganizationWhereInput = {
  post: { some: { state: 'PUBLISHED', deletedAt: null } },
};

@Injectable()
export class Post0ReferralRepository {
  constructor(private prisma: PrismaService) {}

  async getOrCreateCode(organizationId: string) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const org = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { referralCode: true },
      });
      if (!org || org.referralCode) return org?.referralCode ?? null;
      try {
        // Only fills an empty code, so two first visits agree on one code.
        await this.prisma.organization.updateMany({
          where: { id: organizationId, referralCode: null },
          data: { referralCode: makeSecureId(10) },
        });
      } catch (error) {
        // P2002: the random code is taken by another workspace, draw again.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
            error.code !== 'P2002') throw error;
      }
    }
    throw new Error('Could not create an invite code.');
  }

  // Links a new workspace to the one whose code it signed up with. Returns
  // the inviting workspace, or null when the code is unknown or its own.
  async attach(organizationId: string, code: string) {
    const inviter = await this.prisma.organization.findFirst({
      where: { referralCode: code, deletedAt: null, id: { not: organizationId } },
      select: { id: true },
    });
    if (!inviter) return null;
    const { count } = await this.prisma.organization.updateMany({
      where: { id: organizationId, referredById: null },
      data: { referredById: inviter.id },
    });
    return count ? inviter.id : null;
  }

  // Marks invited workspaces that have published a post as qualified, then
  // counts them. Qualified stays set, so the bonus never shrinks afterwards.
  async stats(organizationId: string) {
    await this.prisma.organization.updateMany({
      where: {
        referralQualifiedAt: null,
        referredById: { not: null },
        OR: [{ referredById: organizationId }, { id: organizationId }],
        ...published,
      },
      data: { referralQualifiedAt: new Date() },
    });
    const [joined, posted, self] = await Promise.all([
      this.prisma.organization.count({
        where: { referredById: organizationId, deletedAt: null },
      }),
      this.prisma.organization.count({
        where: { referredById: organizationId, referralQualifiedAt: { not: null } },
      }),
      this.prisma.organization.count({
        where: { id: organizationId, referralQualifiedAt: { not: null } },
      }),
    ]);
    return { joined, posted, invitedAndPosted: self > 0 };
  }
}
