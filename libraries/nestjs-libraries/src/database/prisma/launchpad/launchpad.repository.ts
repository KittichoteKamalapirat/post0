import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaRepository } from '@post0/nestjs-libraries/database/prisma/prisma.service';

const productSelect = {
  id: true,
  slug: true,
  url: true,
  name: true,
  tagline: true,
  description: true,
  logo: true,
  picture: true,
  categories: true,
  price: true,
  makerName: true,
  makerX: true,
  storeUrl: true,
  videoUrl: true,
  offer: true,
  story: true,
  week: true,
  hiddenAt: true,
  _count: { select: { votes: true } },
} satisfies Prisma.LaunchpadProductSelect;

// Whom the emails about a product go to: the owner of its workspace
const makerSelect = {
  select: {
    users: {
      where: {
        role: 'SUPERADMIN',
        disabled: false,
        user: {
          activated: true,
          deletedAt: null as Date | null,
          email: { not: { endsWith: '.invalid' } },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: 1,
      select: { user: { select: { email: true } } },
    },
  },
} satisfies Prisma.OrganizationDefaultArgs;

// Off the site at once when an admin hides it or its workspace is deleted
const onShow: Prisma.LaunchpadProductWhereInput = {
  hiddenAt: null,
  organization: { deletedAt: null },
};

@Injectable()
export class LaunchpadRepository {
  constructor(
    private _launchpadProduct: PrismaRepository<'launchpadProduct'>,
    private _launchpadVote: PrismaRepository<'launchpadVote'>
  ) {}

  // Most votes first. Equal votes: who signed up for the launch first
  getWeek(week: string) {
    return this._launchpadProduct.model.launchpadProduct.findMany({
      where: { ...onShow, week },
      orderBy: [{ votes: { _count: 'desc' } }, { createdAt: 'asc' }],
      select: productSelect,
    });
  }

  getBySlug(slug: string, until: string) {
    return this._launchpadProduct.model.launchpadProduct.findFirst({
      where: { ...onShow, slug, week: { lte: until } },
      select: productSelect,
    });
  }

  getById(id: string) {
    return this._launchpadProduct.model.launchpadProduct.findFirst({
      where: { ...onShow, id },
      select: productSelect,
    });
  }

  getBySite(site: string) {
    return this._launchpadProduct.model.launchpadProduct.findUnique({
      where: { site },
      select: { id: true },
    });
  }

  isSlugTaken(slug: string) {
    return this._launchpadProduct.model.launchpadProduct.findUnique({
      where: { slug },
      select: { id: true },
    });
  }

  getMine(organizationId: string) {
    return this._launchpadProduct.model.launchpadProduct.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: productSelect,
    });
  }

  countAfter(organizationId: string, week: string) {
    return this._launchpadProduct.model.launchpadProduct.count({
      where: { organizationId, week: { gt: week } },
    });
  }

  // Everything that is not over yet, for an admin to look through
  getFrom(week: string) {
    return this._launchpadProduct.model.launchpadProduct.findMany({
      where: { week: { gte: week }, organization: { deletedAt: null } },
      orderBy: { createdAt: 'desc' },
      select: productSelect,
    });
  }

  create(data: Prisma.LaunchpadProductUncheckedCreateInput) {
    return this._launchpadProduct.model.launchpadProduct.create({
      data,
      select: productSelect,
    });
  }

  // One that has been live is hidden and not deleted, or the same product could
  // be launched again every week
  async remove(organizationId: string, id: string, thisWeek: string) {
    const where = { organizationId, id, hiddenAt: null as Date | null };
    const waiting =
      await this._launchpadProduct.model.launchpadProduct.deleteMany({
        where: { ...where, week: { gt: thisWeek } },
      });
    return waiting.count
      ? waiting
      : this._launchpadProduct.model.launchpadProduct.updateMany({
          where,
          data: { hiddenAt: new Date() },
        });
  }

  review(id: string, data: { hiddenAt?: Date | null; week?: string }) {
    return this._launchpadProduct.model.launchpadProduct.updateMany({
      where: { id },
      data,
    });
  }

  vote(productId: string, userId: string) {
    return this._launchpadVote.model.launchpadVote.upsert({
      where: { productId_userId: { productId, userId } },
      create: { productId, userId },
      update: {},
      select: { id: true },
    });
  }

  unvote(productId: string, userId: string) {
    return this._launchpadVote.model.launchpadVote.deleteMany({
      where: { productId, userId },
    });
  }

  countVotes(productId: string) {
    return this._launchpadVote.model.launchpadVote.count({
      where: { productId },
    });
  }

  getVotes(userId: string, week: string) {
    return this._launchpadVote.model.launchpadVote.findMany({
      where: { userId, product: { week } },
      select: { productId: true },
    });
  }

  getMaker(id: string) {
    return this._launchpadProduct.model.launchpadProduct.findUnique({
      where: { id },
      select: { organization: makerSelect },
    });
  }

  // The products of a week whose maker did not get this email yet
  getUntold(week: string, email: 'liveEmailAt' | 'resultEmailAt') {
    return this._launchpadProduct.model.launchpadProduct.findMany({
      where: { ...onShow, week, [email]: null },
      select: {
        id: true,
        name: true,
        tagline: true,
        slug: true,
        organization: makerSelect,
      },
    });
  }

  // False when the maker already got this email
  async claimEmail(id: string, email: 'liveEmailAt' | 'resultEmailAt') {
    const { count } =
      await this._launchpadProduct.model.launchpadProduct.updateMany({
        where: { id, [email]: null },
        data: { [email]: new Date() },
      });
    return count > 0;
  }
}
