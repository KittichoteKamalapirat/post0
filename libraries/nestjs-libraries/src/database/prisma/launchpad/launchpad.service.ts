import { HttpException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import slugify from 'slugify';
import { CUSTOMER_CONTACT_EMAIL } from '@post0/helpers/configuration/brand.config';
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
  launchpadPost,
  launchpadUrl,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.config';
import {
  LaunchProductDto,
  ReviewLaunchDto,
} from '@post0/nestjs-libraries/dtos/launchpad/launchpad.dto';
import {
  emailButton,
  emailLink,
  emailParagraph,
  emailQuote,
  escapeHtml,
  siteUrl,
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
// As a person reads it
const LONG_DAY = 'dddd D MMMM';
// Launches a workspace can have waiting for their Monday
const MAX_WAITING = 3;
// Pages a model describes in a UTC day, for everyone together. The words of the
// page itself do for the rest
const MAX_DESCRIBED_PER_DAY = 1000;
// What else has an address next to the product pages
const RESERVED = [
  'new',
  'mine',
  'signin',
  'api',
  'auth',
  'launchpad',
  'connect',
  'privacy',
  'terms',
  'mcp',
];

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

const badgeOffer = (slug: string) =>
  emailParagraph(
    `There is also ${emailLink(
      'a badge for your site',
      `${launchpadUrl()}/mine?new=${slug}#badge`
    )}, only if you like it.`
  );

// Coco under the title, on its dark tile so that it shows on white
const emailCoco = () =>
  `<img src="${launchpadUrl()}/post0/launchpad/icon.png" width="64" height="64" alt="${LAUNCHPAD_NAME}" style="display:block;margin:0 auto 18px;border-radius:15px;border:0" />`;

// Every launch email ends with a person. Answers go to CUSTOMER_CONTACT_EMAIL
const emailSignature = () =>
  emailParagraph(
    `Have questions or feedback? Just reply to this email or message me on X ${emailLink(
      '@shipsbyshane',
      'https://x.com/shipsbyshane'
    )}.<br />Shane, maker of Post0 and ${LAUNCHPAD_NAME}`
  );

type LaunchpadEmail = { subject: string; html: string[] };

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

// The place in a week that is over, in the order of the site. One product alone,
// or without a vote, has none
const placeIn = (products: LaunchpadProductView[], id: string) => {
  const at = products.findIndex((product) => product.id === id);
  return products.length > 1 && products[at]?.votes ? at + 1 : null;
};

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
    const open = product.week === thisWeek;
    return {
      ...view(product),
      open,
      place: open
        ? null
        : placeIn(
            (await this._launchpadRepository.getWeek(product.week)).map(view),
            product.id
          ),
    };
  }

  // Reads the product's own page, so that the form is filled in already
  async read(address: string): Promise<LaunchpadDraft> {
    this.assertEnabled();
    const { url, page } = await this._siteCheckService.visit(address);
    const draft = this.draft(url, page);
    return { ...draft, ...(await this.describe(draft.name, page)) };
  }

  // The tagline, the categories and the price from a model. Whatever it does not give, or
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
        price: answer.price ?? '',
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
      price: '',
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
      // field by field: the body can carry more than its DTO names
      const product = await this._launchpadRepository.create({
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
      });
      await this.sendWaitingEmail(product);
      return view(product);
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
    const monday = mondayOf(dayjs.utc());
    const lastDay = monday.add(6, 'day').format(LONG_DAY);
    await this.tellMakers(monday, 'liveEmailAt', (product) => {
      const page = `${launchpadUrl()}/${product.slug}`;
      const post = launchpadPost(product, page);
      return {
        subject: `${product.name} is live on ${LAUNCHPAD_NAME}`,
        html: [
          emailParagraph(
            `People can vote for it until the end of ${lastDay} (UTC). ${emailLink(
              'See your page',
              page
            )}.`
          ),
          emailParagraph('Tell people about it today. Here is a post to use:'),
          emailQuote(post),
          emailButton(
            'Schedule it with Post0',
            `${siteUrl()}/launches?newPost=true&text=${encodeURIComponent(
              post
            )}`
          ),
          emailParagraph(
            `Post0 is the social media scheduler that made ${LAUNCHPAD_NAME}. Connect your channels once, pick a time, and it posts for you.`
          ),
          badgeOffer(product.slug),
        ],
      };
    });
  }

  // And once how it did, when the week is over
  async sendResultEmails() {
    const monday = mondayOf(dayjs.utc()).subtract(7, 'day');
    const week = monday.format(DAY);
    // the same order as on the site
    let ranked: LaunchpadProductView[] | undefined;
    await this.tellMakers(
      monday,
      'resultEmailAt',
      async ({ id, name, slug }) => {
        ranked ??= (await this._launchpadRepository.getWeek(week)).map(view);
        const place = placeIn(ranked, id);
        const votes = ranked.find((product) => product.id === id)?.votes ?? 0;
        return {
          subject: place
            ? `${name} finished number ${place} on ${LAUNCHPAD_NAME}`
            : `The launch week of ${name} is over`,
          html: [
            emailParagraph(
              `${
                votes
                  ? `It got ${votes} ${votes === 1 ? 'vote' : 'votes'}${
                      place ? `, among ${ranked.length} products that week` : ''
                    }.`
                  : 'Voting is closed now.'
              } ${emailLink(
                'See the whole week',
                `${launchpadUrl()}/?week=${week}`
              )}.`
            ),
            emailParagraph(
              `Your page stays up, so you can keep sharing it: ${emailLink(
                `${launchpadUrl()}/${slug}`,
                `${launchpadUrl()}/${slug}`
              )}`
            ),
            emailParagraph(
              `What comes next? With Post0, the social media scheduler that made ${LAUNCHPAD_NAME}, you can plan the next posts about ${escapeHtml(
                name
              )} in one sitting.`
            ),
            emailButton(
              'Plan your next post',
              `${siteUrl()}/launches?newPost=true`
            ),
            badgeOffer(slug),
          ],
        };
      }
    );
  }

  private async tellMakers(
    monday: dayjs.Dayjs,
    kind: Parameters<LaunchpadRepository['getUntold']>[1],
    write: (
      product: Awaited<ReturnType<LaunchpadRepository['getUntold']>>[number]
    ) => LaunchpadEmail | Promise<LaunchpadEmail>
  ) {
    // the workflow keeps running after the switch is turned off
    if (!LaunchpadService.enabled()) {
      return;
    }
    const products = await this._launchpadRepository.getUntold(
      monday.format(DAY),
      kind
    );
    for (const product of products) {
      const email = product.organization.users[0]?.user.email;
      if (!email) {
        continue;
      }
      // one email failing never stops the rest
      try {
        const { subject, html } = await write(product);
        if (await this._launchpadRepository.claimEmail(product.id, kind)) {
          await this._notificationService.sendEmail(
            email,
            subject,
            [emailCoco(), ...html, emailSignature()].join(''),
            CUSTOMER_CONTACT_EMAIL
          );
        }
      } catch (err) {
        console.error(`Launch email of ${product.id} could not start:`, err);
      }
    }
  }

  // Says when it goes live. The launch stands also when this cannot be sent
  private async sendWaitingEmail({ id, name, slug, week }: Product) {
    try {
      const maker = await this._launchpadRepository.getMaker(id);
      const email = maker?.organization.users[0]?.user.email;
      if (!email) {
        return;
      }
      const monday = dayjs.utc(week);
      await this._notificationService.sendEmail(
        email,
        `${name} launches on ${monday.format(LONG_DAY)}`,
        [
          emailCoco(),
          emailParagraph(
            `It goes live on ${LAUNCHPAD_NAME} at 00:00 UTC that day, and people can vote for it until the end of ${monday
              .add(6, 'day')
              .format(LONG_DAY)}. We email you when it is live.`
          ),
          emailParagraph(
            `Until then, get your launch day posts ready. We wrote one each for X, LinkedIn and Threads. Change any words you like, and plan them with Post0, the social media scheduler that made ${LAUNCHPAD_NAME}.`
          ),
          emailButton('See your posts', `${launchpadUrl()}/mine?new=${slug}`),
          emailParagraph(
            'Something wrong in it? Take it off on the same page before it is live, and launch it again.'
          ),
          emailSignature(),
        ].join(''),
        CUSTOMER_CONTACT_EMAIL
      );
    } catch (err) {
      console.error(`Launch email of ${id} could not start:`, err);
    }
  }
}
