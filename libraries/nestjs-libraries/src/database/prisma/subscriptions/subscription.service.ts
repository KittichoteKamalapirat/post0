import { hasUnlimitedChannels } from '@post0/nestjs-libraries/integrations/post0-platform.policy';
import { HttpException, Injectable } from '@nestjs/common';
import { pricing } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { SubscriptionRepository } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.repository';
import { IntegrationService } from '@post0/nestjs-libraries/database/prisma/integrations/integration.service';
import { OrganizationService } from '@post0/nestjs-libraries/database/prisma/organizations/organization.service';
import { Organization } from '@prisma/client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { sumBy } from 'lodash';
import { makeId } from '@post0/nestjs-libraries/services/make.is';
import { Post0AccessService } from '@post0/nestjs-libraries/database/prisma/post0/post0-access.service';

dayjs.extend(utc);

// what of a charge bought credits paid. It shrinks first when less is delivered
// than was charged, so bought credits are the first to be given back
const boughtPart = (charge: {
  credits: number;
  allowanceCredits: number | null;
}) => Math.max(0, charge.credits - (charge.allowanceCredits ?? 0));

@Injectable()
export class SubscriptionService {
  constructor(
    private readonly _subscriptionRepository: SubscriptionRepository,
    private readonly _integrationService: IntegrationService,
    private readonly _organizationService: OrganizationService,
    private readonly _post0AccessService: Post0AccessService
  ) {}

  getSubscriptionByOrganizationId(organizationId: string) {
    return this._subscriptionRepository.getSubscriptionByOrganizationId(
      organizationId
    );
  }

  useCredit<T>(
    organization: Organization,
    type = 'ai_images',
    func: () => Promise<T>
  ): Promise<T> {
    return this._subscriptionRepository.useCredit(organization, type, func);
  }

  // The AI images of a Post0 workspace this calendar month (UTC), on any plan
  private async aiImages(organizationId: string) {
    const tier = await this._post0AccessService.planTier(
      organizationId,
      await this.getSubscriptionByOrganizationId(organizationId)
    );
    return {
      tier,
      limit: pricing[tier].image_generation_count,
      used: await this.usedCredits(
        organizationId,
        dayjs.utc().startOf('month'),
        'ai_images'
      ),
    };
  }

  // Every AI image made for a post passes here. Its own credit is written
  // before the count, so images made at the same time can't pass the limit
  // together. Nothing is charged when it stops.
  useImageCredit<T>(organizationId: string, func: () => Promise<T>) {
    return this._subscriptionRepository.useCredit(
      { id: organizationId },
      'ai_images',
      async () => {
        if (this._post0AccessService.enabled()) {
          const { tier, limit, used } = await this.aiImages(organizationId);
          if (used > limit) {
            throw new HttpException(
              tier === 'FREE'
                ? `You have used your ${limit} free AI images this month. Pro has ${pricing.PRO.image_generation_count} a month.`
                : `You have used your ${limit} AI images this month. You get new ones on the 1st.`,
              429
            );
          }
        }
        return func();
      }
    );
  }

  getCode(code: string) {
    return this._subscriptionRepository.getCode(code);
  }

  // Customer-keyed flows must never touch a subscription owned by another provider
  private async isManagedBy(customerId: string, provider: string) {
    const current =
      await this._subscriptionRepository.getSubscriptionByCustomerId(
        customerId
      );
    return !current || current.provider === provider;
  }

  async deleteSubscription(customerId: string, provider: string) {
    if (!(await this.isManagedBy(customerId, provider))) {
      return { count: 0 };
    }
    await this.modifySubscription(
      customerId,
      pricing.FREE.channel || 0,
      'FREE'
    );
    return this._subscriptionRepository.deleteSubscriptionByCustomerId(
      customerId,
      provider
    );
  }

  // Store-managed subscriptions (RevenueCat etc.) have no Stripe customer, they are keyed by org
  async deleteSubscriptionByOrgId(organizationId: string, provider: string) {
    const current = await this._subscriptionRepository.getSubscriptionByOrgId(
      organizationId
    );
    if (!current || current.provider !== provider || current.isLifetime) {
      return false;
    }

    await this.modifySubscriptionByOrg(
      organizationId,
      pricing.FREE.channel || 0,
      'FREE'
    );
    return this._subscriptionRepository.deleteSubscriptionByOrgId(
      organizationId,
      provider
    );
  }

  updateCustomerId(organizationId: string, customerId: string) {
    return this._subscriptionRepository.updateCustomerId(
      organizationId,
      customerId
    );
  }

  updateCancelAt(organizationId: string, cancelAt: number | null) {
    return this._subscriptionRepository.updateCancelAt(
      organizationId,
      cancelAt
    );
  }

  async checkSubscription(organizationId: string, subscriptionId: string) {
    return await this._subscriptionRepository.checkSubscription(
      organizationId,
      subscriptionId
    );
  }

  private async applyChannelLimit(
    organizationId: string,
    totalChannels: number,
    previousLimit: number,
    paid: boolean
  ) {
    if (hasUnlimitedChannels()) return;

    const allChannels = await this._integrationService.getIntegrationsList(
      organizationId
    );
    const currentTotalChannels = allChannels.filter((f) => !f.disabled);

    if (currentTotalChannels.length > totalChannels) {
      await this._integrationService.disableIntegrations(
        organizationId,
        currentTotalChannels.length - totalChannels
      );
    }

    // channels are auto-disabled when a subscription lapses; once the new plan
    // can hold all of them and the limit grew, enable everything back (partial
    // enabling or same-plan updates would risk enabling channels the user
    // disabled on purpose)
    if (
      paid &&
      currentTotalChannels.length < allChannels.length &&
      allChannels.length <= totalChannels &&
      totalChannels > previousLimit
    ) {
      try {
        await this._integrationService.enableAllIntegrations(organizationId);
      } catch (err) {
        console.error(
          'Error enabling channels after subscription change:',
          err
        );
      }
    }
  }

  async modifySubscriptionByOrg(
    organizationId: string,
    totalChannels: number,
    billing: 'FREE' | 'STANDARD' | 'TEAM' | 'PRO' | 'ULTIMATE'
  ) {
    if (!organizationId) {
      return false;
    }

    const getCurrentSubscription =
      (await this._subscriptionRepository.getSubscriptionByOrgId(
        organizationId
      ))!;

    const from = pricing[getCurrentSubscription?.subscriptionTier || 'FREE'];
    const to = pricing[billing];

    await this.applyChannelLimit(
      organizationId,
      totalChannels,
      getCurrentSubscription?.totalChannels || 0,
      billing !== 'FREE'
    );

    if (from.team_members && !to.team_members) {
      await this._organizationService.disableOrEnableNonSuperAdminUsers(
        organizationId,
        true
      );
    }

    if (!from.team_members && to.team_members) {
      await this._organizationService.disableOrEnableNonSuperAdminUsers(
        organizationId,
        false
      );
    }

    if (billing === 'FREE') {
      await this._integrationService.changeActiveCron(organizationId);
    }

    return true;
  }

  async modifySubscription(
    customerId: string,
    totalChannels: number,
    billing: 'FREE' | 'STANDARD' | 'TEAM' | 'PRO' | 'ULTIMATE'
  ) {
    if (!customerId) {
      return false;
    }

    const getOrgByCustomerId =
      await this._subscriptionRepository.getOrganizationByCustomerId(
        customerId
      );

    const getCurrentSubscription =
      (await this._subscriptionRepository.getSubscriptionByCustomerId(
        customerId
      ))!;

    if (
      !getOrgByCustomerId ||
      (getCurrentSubscription && getCurrentSubscription?.isLifetime)
    ) {
      return false;
    }

    const from = pricing[getCurrentSubscription?.subscriptionTier || 'FREE'];
    const to = pricing[billing];

    await this.applyChannelLimit(
      getOrgByCustomerId.id,
      totalChannels,
      getCurrentSubscription?.totalChannels || 0,
      billing !== 'FREE'
    );

    if (from.team_members && !to.team_members) {
      await this._organizationService.disableOrEnableNonSuperAdminUsers(
        getOrgByCustomerId?.id!,
        true
      );
    }

    if (!from.team_members && to.team_members) {
      await this._organizationService.disableOrEnableNonSuperAdminUsers(
        getOrgByCustomerId?.id!,
        false
      );
    }

    if (billing === 'FREE') {
      await this._integrationService.changeActiveCron(getOrgByCustomerId?.id!);
    }

    return true;
  }

  async createOrUpdateSubscription(
    provider: string,
    isTrailing: boolean,
    identifier: string,
    customerId: string,
    totalChannels: number,
    billing: 'STANDARD' | 'TEAM' | 'PRO' | 'ULTIMATE',
    period: 'MONTHLY' | 'YEARLY',
    cancelAt: number | null,
    code?: string,
    org?: string
  ) {
    if (!code) {
      if (!(await this.isManagedBy(customerId, provider))) {
        return {};
      }
      try {
        const load = await this.modifySubscription(
          customerId,
          totalChannels,
          billing
        );
        if (!load) {
          return {};
        }
      } catch (e) {
        console.error('Error modifying subscription:', e);
        return {};
      }
    }
    return this._subscriptionRepository.createOrUpdateSubscription(
      provider,
      isTrailing,
      identifier,
      customerId,
      totalChannels,
      billing,
      period,
      cancelAt,
      code,
      org ? { id: org } : undefined
    );
  }

  async createOrUpdateSubscriptionByOrg(
    isTrailing: boolean,
    organizationId: string,
    provider: string,
    identifier: string,
    totalChannels: number,
    billing: 'STANDARD' | 'TEAM' | 'PRO' | 'ULTIMATE',
    period: 'MONTHLY' | 'YEARLY',
    cancelAt: number | null
  ) {
    const current = await this._subscriptionRepository.getSubscriptionByOrgId(
      organizationId
    );
    if (current && (current.isLifetime || current.provider !== provider)) {
      return {};
    }

    try {
      const load = await this.modifySubscriptionByOrg(
        organizationId,
        totalChannels,
        billing
      );
      if (!load) {
        return {};
      }
    } catch (e) {
      console.error('Error modifying subscription:', e);
      return {};
    }

    return this._subscriptionRepository.createOrUpdateSubscription(
      provider,
      isTrailing,
      identifier,
      '',
      totalChannels,
      billing,
      period,
      cancelAt,
      undefined,
      { id: organizationId }
    );
  }

  getSubscriptionByIdentifier(identifier: string) {
    return this._subscriptionRepository.getSubscriptionByIdentifier(identifier);
  }

  // For work that is metered (minutes) and outlives a single call, so it can't
  // be wrapped in useCredit: the caller picks the id, charging twice is one
  // row, and the same id refunds it on failure
  chargeCredits(
    id: string,
    organizationId: string,
    type: string,
    credits: number,
    allowanceCredits?: number
  ) {
    return this._subscriptionRepository.chargeCredits(
      id,
      organizationId,
      type,
      credits,
      allowanceCredits
    );
  }

  // What bought credits add to a balance: how many are left, and how many of
  // the credits used since `from` they paid for
  async extraCredits(organizationId: string, from: dayjs.Dayjs, type: string) {
    const purchases = await this._subscriptionRepository.getCreditPurchases(
      organizationId,
      type
    );
    if (!purchases.length) {
      return { extra: 0, covered: 0 };
    }

    const charges = await this._subscriptionRepository.getPackCharges(
      organizationId,
      type
    );
    const bought = sumBy(purchases, (p) => p.credits - p.removedCredits);

    return {
      extra: Math.max(0, bought - sumBy(charges, boughtPart)),
      covered: sumBy(
        charges.filter((p) => !from.isAfter(p.createdAt)),
        boughtPart
      ),
    };
  }

  // false when this checkout was already recorded
  addCreditPurchase(
    purchase: Parameters<SubscriptionRepository['addCreditPurchase']>[0]
  ) {
    return this._subscriptionRepository.addCreditPurchase(purchase);
  }

  // newest first
  async getCreditPurchases(organizationId: string, type: string) {
    return (
      await this._subscriptionRepository.getCreditPurchases(
        organizationId,
        type
      )
    ).reverse();
  }

  // Takes back the share of a purchase that was given back, out of what of it
  // is still unspent: never more, so a balance does not go below zero
  async refundCreditPurchase(
    paymentId: string,
    refunded: number,
    total: number
  ) {
    if (!paymentId || !(refunded > 0) || !(total > 0)) {
      return;
    }

    // another event of the same payment can write first, then it is read again
    for (let attempt = 0; attempt < 3; attempt++) {
      const purchase =
        await this._subscriptionRepository.getCreditPurchaseByPayment(
          paymentId
        );
      if (!purchase) {
        return;
      }

      const share = Math.min(1, refunded / total);
      const refundedAmount = Math.round(purchase.amount * share);
      if (refundedAmount <= purchase.refundedAmount) {
        return;
      }

      // What is unspent is read, not locked: a check charged between this and
      // the write below can be paid with credits that are then taken back. It
      // is no more than what is charged in that moment, the balance does not
      // show below zero, and the excess comes out of the next pack bought
      const removed = Math.max(
        0,
        Math.min(
          await this.unspentOf(purchase),
          Math.floor(purchase.credits * share) - purchase.removedCredits
        )
      );
      const { count } =
        await this._subscriptionRepository.setCreditPurchaseRefund(
          purchase,
          purchase.refundedAmount,
          {
            refundedAmount,
            removedCredits: purchase.removedCredits + removed,
            status: share === 1 ? 'refunded' : 'partly_refunded',
          }
        );
      if (count) {
        console.log('credit_purchase_refunded', {
          purchase: purchase.id,
          organization: purchase.organizationId,
          refundedAmount,
          removed,
        });
        return;
      }
    }

    console.error('credit_purchase_refund_not_saved', { paymentId });
  }

  // the oldest purchase is spent first
  private async unspentOf({
    id,
    organizationId,
    type,
  }: {
    id: string;
    organizationId: string;
    type: string;
  }) {
    const purchases = await this._subscriptionRepository.getCreditPurchases(
      organizationId,
      type
    );
    let spent = sumBy(
      await this._subscriptionRepository.getPackCharges(organizationId, type),
      boughtPart
    );

    for (const purchase of purchases) {
      const credits = purchase.credits - purchase.removedCredits;
      const used = Math.min(credits, spent);
      spent -= used;
      if (purchase.id === id) {
        return credits - used;
      }
    }

    return 0;
  }

  usedCredits(organizationId: string, from: dayjs.Dayjs, type: string) {
    return this._subscriptionRepository.getCreditsFrom(
      organizationId,
      from,
      type
    );
  }

  refundCredits(organizationId: string, id: string) {
    return this._subscriptionRepository.refundCredits(organizationId, id);
  }

  async getSubscription(organizationId: string) {
    return this._subscriptionRepository.getSubscription(organizationId);
  }

  private currentPeriodStart(subscriptionCreatedAt: Date) {
    let date = dayjs(subscriptionCreatedAt);
    while (date.isBefore(dayjs())) {
      date = date.add(1, 'month');
    }

    return date.subtract(1, 'month');
  }

  async resetCredits(organizationId: string, type: string) {
    const subscription = await this._subscriptionRepository.getSubscription(
      organizationId
    );

    if (!subscription) {
      return null;
    }

    const { count } = await this._subscriptionRepository.deleteCreditsFrom(
      organizationId,
      this.currentPeriodStart(subscription.createdAt),
      type
    );

    return { deleted: count };
  }

  async checkCredits(organization: Organization, checkType = 'ai_images') {
    if (checkType === 'ai_images' && this._post0AccessService.enabled()) {
      const { limit, used } = await this.aiImages(organization.id);
      return { credits: Math.max(0, limit - used) };
    }

    // @ts-ignore
    const type = organization?.subscription?.subscriptionTier || 'FREE';

    if (type === 'FREE') {
      return { credits: 0 };
    }

    const checkFromMonth = this.currentPeriodStart(
      // @ts-ignore
      organization.subscription.createdAt
    );
    const imageGenerationCount =
      checkType === 'ai_images'
        ? pricing[type].image_generation_count
        : checkType === 'clipping_minutes'
        ? pricing[type].clipping_minutes
        : pricing[type].generate_videos;

    const totalUse = await this._subscriptionRepository.getCreditsFrom(
      organization.id,
      checkFromMonth,
      checkType
    );

    return {
      credits: imageGenerationCount - totalUse,
    };
  }

  async addSubscription(
    orgId: string,
    userId: string,
    subscription: any,
    provider: string
  ) {
    await this._subscriptionRepository.setCustomerId(orgId, userId);
    return this.createOrUpdateSubscription(
      provider,
      false,
      makeId(5),
      userId,
      pricing[subscription].channel!,
      subscription,
      'MONTHLY',
      null,
      undefined,
      orgId
    );
  }
}
