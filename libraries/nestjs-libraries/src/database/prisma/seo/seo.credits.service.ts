import { HttpException, Injectable } from '@nestjs/common';
import { Organization, User } from '@prisma/client';
import {
  SEO_CREDITS_TYPE,
  SeoService,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import { SubscriptionService } from '@post0/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { creditPacks } from '@post0/nestjs-libraries/database/prisma/subscriptions/pricing';
import { PaymentService } from '@post0/nestjs-libraries/services/payment/payment.service';

const HISTORY = 20;

// Buying extra SEO credits. A pack is a single payment on the web, whoever the
// workspace's subscription is with, the app stores included
@Injectable()
export class SeoCreditsService {
  constructor(
    private _subscriptionService: SubscriptionService,
    private _paymentService: PaymentService
  ) {}

  private assertEnabled(on: boolean) {
    if (!on) {
      throw new HttpException('Not found', 404);
    }
  }

  private provider() {
    return this._paymentService.getDefaultProvider('web');
  }

  async list(org: string) {
    this.assertEnabled(SeoService.packsEnabled(org));
    const purchases = await this._subscriptionService.getCreditPurchases(
      org,
      SEO_CREDITS_TYPE
    );

    return {
      packs: creditPacks[SEO_CREDITS_TYPE],
      purchases: purchases
        .slice(0, HISTORY)
        .map((purchase) => ({
          id: purchase.id,
          credits: purchase.credits,
          removedCredits: purchase.removedCredits,
          amount: purchase.amount,
          currency: purchase.currency,
          status: purchase.status,
          createdAt: purchase.createdAt,
        })),
    };
  }

  async buy(org: Organization, user: User, packId: string) {
    this.assertEnabled(SeoService.packsEnabled(org.id));
    if (org.post0Guest || user.post0Guest) {
      throw new HttpException('Sign in before purchasing.', 403);
    }
    const pack = creditPacks[SEO_CREDITS_TYPE].find((p) => p.id === packId);
    if (!pack) {
      throw new HttpException('Not found', 404);
    }

    return this.provider().buyCredits(
      org.id,
      {
        ...pack,
        type: SEO_CREDITS_TYPE,
        name: `${pack.credits.toLocaleString('en-US')} SEO credits`,
      },
      '/seo',
      user.email
    );
  }

  async confirm(org: string, session: string) {
    // a checkout opened while packs were sold can be paid after they stop
    this.assertEnabled(SeoService.enabledFor(org));
    return this.provider().confirmCredits(org, session);
  }
}
