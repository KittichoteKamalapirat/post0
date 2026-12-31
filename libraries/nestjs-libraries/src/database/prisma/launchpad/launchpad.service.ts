import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import slugify from 'slugify';
import { LaunchpadRepository } from '@post0/nestjs-libraries/database/prisma/launchpad/launchpad.repository';
import { MediaService } from '@post0/nestjs-libraries/database/prisma/media/media.service';
import { NotificationService } from '@post0/nestjs-libraries/database/prisma/notifications/notification.service';
import {
  LAUNCHPAD_LENGTHS,
  LAUNCHPAD_NAME,
  LaunchpadCategory,
  LaunchpadDraft,
  LaunchpadMine,
  LaunchpadProductView,
  LaunchpadWeek,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import {
  LaunchProductDto,
  ReviewLaunchDto,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';
import {
  emailButton,
  emailParagraph,
  escapeHtml,
} from '@post0/nestjs-libraries/emails/email.templates';
import { isHostOn } from '@post0/nestjs-libraries/integrations/social/public-link';
import { isSafePublicHttpsUrl } from '@post0/nestjs-libraries/dtos/webhooks/webhook.url.validator';
import {
  SiteCheckService,
  STORES,
} from '@post0/nestjs-libraries/site-check/site-check.service';
import { SitePage } from '@post0/nestjs-libraries/site-check/site-check.page';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import { orgPrefix } from '@post0/nestjs-libraries/upload/media.key';
import { UploadFactory } from '@post0/nestjs-libraries/upload/upload.factory';

dayjs.extend(utc);

const DAY = 'YYYY-MM-DD';
// Launches a workspace can have waiting for their Monday
const MAX_WAITING = 3;
// Pages a model describes in a UTC day, for everyone together. The words of the
// page itself do for the rest
const MAX_DESCRIBED_PER_DAY = 1000;
// What else has an address next to the product pages
const RESERVED = ['new', 'mine', 'signin', 'api', 'auth', 'launchpad'];

const CATEGORY_WORDS: [LaunchpadCategory, RegExp][] = [
  ['AI', /\b(ai|gpt|llm|agents?)\b/i],
  ['Developer tools', /\b(api|developers?|code|coding|sdk|deploy)\b/i],
  ['Design', /\b(design|designers?|logos?|fonts?|figma)\b/i],
  ['Marketing', /\b(marketing|social media|seo|audience|newsletters?)\b/i],
  ['Money', /\b(money|budget|invoices?|finance|payments?)\b/i],
  ['Health', /\b(health|fitness|workouts?|sleep|habits?)\b/i],
  ['Food', /\b(food|recipes?|cooking|meals?)\b/i],
  ['Games', /\b(games?|puzzles?)\b/i],
  ['Productivity', /\b(productivity|tasks?|notes?|calendar|to-?dos?)\b/i],
];

type Product = NonNullable<
  Awaited<ReturnType<LaunchpadRepository['getBySlug']>>
>;

// Weeks are UTC for everybody, so all share one deadline
const mondayOf = (date: dayjs.Dayjs) =>
  date.startOf('day').subtract((date.day() + 6) % 7, 'day');

const view = ({
  _count,
  hiddenAt,
  ...product
}: Product): LaunchpadProductView => ({ ...product, votes: _count.votes });

// Cut at a word, so that nothing ends in half of one
const cut = (text: string, max: number) =>
  text.length <= max
    ? text
    : text
        .slice(0, max + 1)
        .replace(/\s+\S*$/, '')
        .slice(0, max)
        .replace(/[\s,;:.–—-]+$/, '');

@Injectable()
export class LaunchpadService {
  private storage = UploadFactory.createStorage();
  constructor(
    private _launchpadRepository: LaunchpadRepository,
    private _siteCheckService: SiteCheckService,
    private _mediaService: MediaService,
    private _notificationService: NotificationService,
    private _openaiService: OpenaiService
  ) {}

  static enabled() {
    return !!launchpadUrl();
  }

  private assertEnabled() {
    if (!LaunchpadService.enabled()) {
      throw new HttpException('Not found', 404);
    }
  }

  async getWeek(week?: string, now = dayjs.utc()): Promise<LaunchpadWeek> {
    this.assertEnabled();
    const monday = mondayOf(now);
    const thisWeek = monday.format(DAY);
    const shown = week || thisWeek;
    // nobody sees a week before it starts
    if (shown > thisWeek) {
      throw new HttpException('Not found', 404);
    }
    return {
      week: shown,
      open: shown === thisWeek,
      thisWeek,
      lastWeek: monday.subtract(7, 'day').format(DAY),
      products: (await this._launchpadRepository.getWeek(shown)).map(view),
    };
  }

  async getProduct(slug: string, now = dayjs.utc()) {
    this.assertEnabled();
    const thisWeek = mondayOf(now).format(DAY);
    const product = await this._launchpadRepository.getBySlug(slug, thisWeek);
    if (!product) {
      throw new HttpException('Not found', 404);
    }
    return { ...view(product), open: product.week === thisWeek };
  }

  // Reads the product's own page, so that the form is filled in already
  async read(address: string): Promise<LaunchpadDraft> {
    this.assertEnabled();
    const { url, page } = await this._siteCheckService.visit(address);
    const draft = this.draft(url, page);
    return { ...draft, ...(await this.describe(draft.name, page)) };
  }

  // The tagline and the categories from a model. Whatever it does not give, or
  // gives wrong, stays as the draft has it
  private async describe(
    name: string,
    { title, description, headings, excerpt }: SitePage
  ): Promise<Partial<LaunchpadDraft>> {
    if (!description && !headings.length && !excerpt) {
      return {};
    }
    try {
      const key = `launchpadDescribed:${dayjs.utc().format(DAY)}`;
      const count = await ioRedis.incr(key);
      await ioRedis.expire(key, 2 * 24 * 3600);
      if (count > MAX_DESCRIBED_PER_DAY) {
        return {};
      }
      const answer = await this._openaiService.describeProduct({
        name,
        title: cut(title ?? '', 200),
        description: cut(description ?? '', 500),
        headings: headings.slice(0, 10).map((heading) => cut(heading, 200)),
        excerpt,
      });
      const tagline = answer.tagline.trim().replace(/\.$/, '');
      // Other says nothing next to a real one
      const categories = [...new Set(answer.categories)]
        .filter((category, _, all) => category !== 'Other' || all.length === 1)
        .slice(0, LAUNCHPAD_LENGTHS.categories);
      return {
        ...(tagline &&
        tagline.length <= LAUNCHPAD_LENGTHS.tagline &&
        !/[<>\n]|https?:|www\./i.test(tagline)
          ? { tagline }
          : {}),
        ...(categories.length ? { categories } : {}),
      };
    } catch (err) {
      console.error('A launch page could not be described:', err);
      return {};
    }
  }

  private draft(url: URL, page: SitePage): LaunchpadDraft {
    const isStore = isHostOn(url, STORES);
    const parts = (page.title ?? '')
      // the App Store starts its titles with a mark that nobody can see
      .replace(/\u200e/g, '')
      .split(/\s[|–—-]\s|:\s/)
      .map((part) => part.trim())
      .filter(Boolean);
    const host = url.hostname.replace(/^www\./, '').split('.')[0];
    const name =
      [isStore ? null : page.siteName, parts[0]].find(
        (text) => text && text.length <= LAUNCHPAD_LENGTHS.name
      ) ?? host.charAt(0).toUpperCase() + host.slice(1);
    const description = page.description ?? page.headings[0] ?? '';
    const lines = [
      ...parts.filter((part) => part.toLowerCase() !== name.toLowerCase()),
      ...page.headings,
      description.split(/(?<=[.!?])\s/)[0],
    ].map((line) => line.replace(/\.$/, ''));
    const about = `${page.title} ${description} ${page.headings.join(' ')}`;

    return {
      url: url.href,
      name,
      tagline:
        lines.find(
          (line) =>
            line.length >= 12 && line.length <= LAUNCHPAD_LENGTHS.tagline
        ) ?? cut(description, LAUNCHPAD_LENGTHS.tagline),
      description: cut(description, LAUNCHPAD_LENGTHS.description),
      // a store's own icon is not the app's
      logo: this.pictureOn(url, isStore ? page.image : page.icon),
      picture: isStore ? null : this.pictureOn(url, page.image),
      categories: CATEGORY_WORDS.filter(([, words]) => words.test(about))
        .map(([category]) => category)
        .slice(0, LAUNCHPAD_LENGTHS.categories),
    };
  }

  // Our storage takes no SVG and no ICO
  private pictureOn(page: URL, address: string) {
    try {
      const url = new URL(address, page);
      return address &&
        url.protocol === 'https:' &&
        !/\.(svg|ico)$/i.test(url.pathname)
        ? url.href
        : null;
    } catch {
      return null;
    }
  }

  async launch(organizationId: string, body: LaunchProductDto) {
    this.assertEnabled();
    const url = this._siteCheckService.address(body.url, true);
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.*|ref)$/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    const site = `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(
      /\/+$/,
      ''
    )}${isHostOn(url, STORES) ? url.search : ''}`;
    if (await this._launchpadRepository.getBySite(site)) {
      throw this.alreadyLaunched();
    }

    const monday = mondayOf(dayjs.utc());
    const waiting = await this._launchpadRepository.countAfter(
      organizationId,
      monday.format(DAY)
    );
    if (waiting >= MAX_WAITING) {
      throw new HttpException(
        `You have ${MAX_WAITING} launches waiting already. Come back when one of them is live.`,
        400
      );
    }

    const [logo, picture] = await Promise.all([
      this.keepPicture(organizationId, body.logo),
      this.keepPicture(organizationId, body.picture),
    ]);
    try {
      return view(
        // field by field: the body can carry more than its DTO names
        await this._launchpadRepository.create({
          name: body.name,
          tagline: body.tagline,
          description: body.description,
          categories: body.categories,
          price: body.price,
          makerName: body.makerName,
          makerX: body.makerX,
          storeUrl: body.storeUrl,
          videoUrl: body.videoUrl,
          offer: body.offer,
          story: body.story,
          organizationId,
          url: url.href,
          site,
          slug: await this.freeSlug(body.name, url),
          logo,
          picture,
          week: monday.add(7, 'day').format(DAY),
        })
      );
    } catch (err) {
      // the same product sent twice at once
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        if (String(err.meta?.target).includes('slug')) {
          throw new HttpException(
            'Somebody just launched a product with this name. Please try again.',
            409
          );
        }
        throw this.alreadyLaunched();
      }
      throw err;
    }
  }

  private alreadyLaunched() {
    return new HttpException(
      `This product is already on ${LAUNCHPAD_NAME}.`,
      409
    );
  }

  private async freeSlug(name: string, url: URL) {
    const base =
      slugify(name, { lower: true, strict: true }) ||
      slugify(url.hostname.replace(/^www\./, ''), {
        lower: true,
        strict: true,
      });
    let slug = base;
    for (
      let next = 2;
      RESERVED.includes(slug) ||
      (await this._launchpadRepository.isSlugTaken(slug));
      next++
    ) {
      slug = `${base}-${next}`;
    }
    return slug;
  }

  // The site shows only pictures from our own storage: one on somebody else's
  // server could be swapped after the launch. A product is still launched when
  // its picture cannot be loaded.
  private async keepPicture(organizationId: string, address?: string) {
    if (!address) {
      return null;
    }
    if (
      this.storage.publicUrl &&
      address.startsWith(this.storage.publicUrl(orgPrefix(organizationId)))
    ) {
      return address;
    }
    if (!(await isSafePublicHttpsUrl(address))) {
      return null;
    }
    try {
      const { path } = await this._mediaService.uploadFromUrl(
        organizationId,
        address
      );
      return /\.(png|jpe?g|gif|webp|avif)$/i.test(path) ? path : null;
    } catch {
      return null;
    }
  }

  async getMine(organizationId: string): Promise<LaunchpadMine> {
    this.assertEnabled();
    return this.withState(
      await this._launchpadRepository.getMine(organizationId)
    );
  }

  private withState(products: Product[]): LaunchpadMine {
    const thisWeek = mondayOf(dayjs.utc()).format(DAY);
    return {
      products: products.map((product) => ({
        ...view(product),
        state: product.hiddenAt
          ? ('hidden' as const)
          : product.week > thisWeek
          ? ('waiting' as const)
          : product.week === thisWeek
          ? ('live' as const)
          : ('over' as const),
      })),
    };
  }

  async remove(organizationId: string, id: string) {
    this.assertEnabled();
    const { count } = await this._launchpadRepository.remove(
      organizationId,
      id,
      mondayOf(dayjs.utc()).format(DAY)
    );
    if (!count) {
      throw new HttpException('Not found', 404);
    }
    return { removed: true };
  }

  async getVotes(userId: string) {
    this.assertEnabled();
    const votes = await this._launchpadRepository.getVotes(
      userId,
      mondayOf(dayjs.utc()).format(DAY)
    );
    return { products: votes.map(({ productId }) => productId) };
  }

  async vote(userId: string, id: string, voted: boolean) {
    this.assertEnabled();
    const product = await this._launchpadRepository.getById(id);
    const thisWeek = mondayOf(dayjs.utc()).format(DAY);
    if (!product || product.week > thisWeek) {
      throw new HttpException('Not found', 404);
    }
    if (product.week < thisWeek) {
      throw new HttpException('Voting for this week is over.', 400);
    }
    if (voted) {
      await this._launchpadRepository.vote(id, userId);
    } else {
      await this._launchpadRepository.unvote(id, userId);
    }
    return { voted, votes: await this._launchpadRepository.countVotes(id) };
  }

  async getForReview() {
    this.assertEnabled();
    return this.withState(
      await this._launchpadRepository.getFrom(mondayOf(dayjs.utc()).format(DAY))
    );
  }

  async review(id: string, { hidden, now }: ReviewLaunchDto) {
    this.assertEnabled();
    const { count } = await this._launchpadRepository.review(id, {
      ...(hidden === undefined ? {} : { hiddenAt: hidden ? new Date() : null }),
      ...(now ? { week: mondayOf(dayjs.utc()).format(DAY) } : {}),
    });
    if (!count) {
      throw new HttpException('Not found', 404);
    }
    return { reviewed: true };
  }

  // Each maker hears once that the product is live
  async sendLiveEmails() {
    // the workflow keeps running after the switch is turned off
    if (!LaunchpadService.enabled()) {
      return;
    }
    const products = await this._launchpadRepository.getUntold(
      mondayOf(dayjs.utc()).format(DAY)
    );
    for (const { id, name, slug, organization } of products) {
      const email = organization.users[0]?.user.email;
      if (!email) {
        continue;
      }
      // one email failing never stops the rest
      try {
        if (await this._launchpadRepository.claimLiveEmail(id)) {
          await this._notificationService.sendEmail(
            email,
            `${name} is live on ${LAUNCHPAD_NAME}`,
            `${emailParagraph(
              `People can vote for ${escapeHtml(
                name
              )} until Sunday night (UTC). Share your page with the people who would like it.`
            )}${emailButton('See your page', `${launchpadUrl()}/${slug}`)}`
          );
        }
      } catch (err) {
        console.error(`Launch email of ${id} could not start:`, err);
      }
    }
  }
}
