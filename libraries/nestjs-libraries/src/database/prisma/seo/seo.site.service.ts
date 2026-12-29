import { HttpException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { uniqBy } from 'lodash';
import { SeoService } from '@post0/nestjs-libraries/database/prisma/seo/seo.service';
import {
  brandKey,
  domainStem,
  matchBrands,
  onSite,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import {
  SeoCompetitorDto,
  SeoSetup,
  SeoSetupDraft,
  SeoWebsiteDto,
} from '@post0/nestjs-libraries/dtos/seo/seo.dto';
import { SiteCheckResult } from '@post0/nestjs-libraries/dtos/site-check/site.check.dto';
import { asText } from '@post0/nestjs-libraries/integrations/social/public-link';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { generationError } from '@post0/nestjs-libraries/openai/generation.error';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';

// longer than the reading and both tries of the model
const SETUP_LOCK_SECONDS = 120;
// free for the customer, but each one reads a website and asks a model
const MAX_SETUPS_PER_DAY = 10;
const MAX_SITE_VISITS_PER_DAY = 60;
const UNREAD =
  'We could not read that website. You can still fill in the form yourself.';

// "this tool" or "it" points at a page the assistant being asked never saw
const NEEDS_THE_PAGE =
  /\bthis (tool|app|product|service|platform|software|site|website|company)\b|\bits\b|\b(does|can|will|would|should) it\b/i;

// what the model listed, held to the limits of the form it fills
export const cleanSetup = (draft: SeoSetupDraft, domain: string): SeoSetup => {
  const site = domain.replace(/^www\./, '');
  const brand = asText(draft.brand, 80) || '';
  const description = asText(draft.description, 600) || '';
  const own = [{ name: brand, domain: site, own: true }];
  // "Acme Inc" at acme.com is also just "Acme"
  const stem = domainStem(site);
  if (stem && brandKey(brand).startsWith(brandKey(stem))) {
    own.push({ name: stem, domain: site, own: true });
  }

  return {
    brand,
    description: description.length >= 10 ? description : '',
    questions: uniqBy(
      draft.questions
        .map((p) => asText(p, Infinity) || '')
        .filter(
          (p) =>
            p.length >= 5 &&
            p.length <= 300 &&
            !NEEDS_THE_PAGE.test(p) &&
            // a question that names the customer says nothing about who gets named
            !matchBrands(p, [], own).some((match) => match.mentioned)
        ),
      (p) => p.toLowerCase()
    ).slice(0, 5),
    competitors: uniqBy(
      draft.competitors.flatMap((p) => {
        const rival = plainToInstance(SeoCompetitorDto, {
          name: asText(p.name, 80) || '',
          domain: p.domain || undefined,
        });
        const wrong = validateSync(rival).map((error) => error.property);
        if (wrong.includes('name')) {
          return [];
        }
        return [
          {
            name: rival.name,
            ...(rival.domain && !wrong.includes('domain')
              ? { domain: rival.domain }
              : {}),
          },
        ];
      }),
      (p) => p.name.toLowerCase()
    )
      .filter(
        (p) =>
          p.name.toLowerCase() !== brand.toLowerCase() &&
          !(p.domain && onSite(p.domain, site))
      )
      .slice(0, 5),
  };
};

@Injectable()
export class SeoSiteService {
  constructor(
    private _seoService: SeoService,
    private _siteCheckService: SiteCheckService,
    private _openAi: OpenaiService
  ) {}

  // what the home page says, as the shared checker reads it
  private async read(domain: string) {
    let seen: SiteCheckResult['seen'];
    try {
      ({ seen } = await this._siteCheckService.check(domain));
    } catch (err) {
      // the checker's reasons are written for its own page, not for this form
      if (!(err instanceof HttpException)) {
        throw err;
      }
      throw err.getStatus() === 429
        ? new HttpException(
            'This website was checked a lot in the last hour. Please try again later.',
            429
          )
        : new HttpException(UNREAD, 422);
    }

    const { title, description, heading, text } = seen;
    if (!title && !description && !heading && !text) {
      throw new HttpException(UNREAD, 422);
    }
    // the checker keeps only the start of a long page, so this costs no more
    return { title, description, heading, text };
  }

  // our server does the visiting, so a workspace gets so many websites a day
  private async countVisit(org: string) {
    if (
      (await this._seoService.countToday('seoSiteVisits', org)) >
      MAX_SITE_VISITS_PER_DAY
    ) {
      throw new HttpException(
        'You checked a lot of websites today. Try again tomorrow.',
        429
      );
    }
  }

  // the public tool's check as it is: nothing is charged or stored
  async check(org: string, { domain }: SeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    await this.countVisit(org);
    return this._siteCheckService.check(domain);
  }

  async setup(org: string, { domain }: SeoWebsiteDto) {
    this._seoService.assertEnabled(org);
    if (!process.env.OPENAI_API_KEY) {
      throw new HttpException(
        'We cannot fill in from a website right now. You can still fill in the form yourself.',
        503
      );
    }

    return this._seoService.withLock(
      `seoSetup:${org}`,
      SETUP_LOCK_SECONDS,
      'We are already reading your website. Wait for it to finish.',
      async () => {
        await this.countVisit(org);
        const page = await this.read(domain);
        // counted when the model is asked, a website we could not read is free
        if (
          (await this._seoService.countToday('seoSetup', org)) >
          MAX_SETUPS_PER_DAY
        ) {
          throw new HttpException(
            'You filled in from a website a lot today. Try again tomorrow.',
            429
          );
        }

        try {
          return cleanSetup(
            await this._openAi.draftSeoSetup(domain, page),
            domain
          );
        } catch (err) {
          throw generationError(err);
        }
      }
    );
  }
}
