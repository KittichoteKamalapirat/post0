import { HttpException, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { sortBy, uniq, upperFirst } from 'lodash';
import { parse } from 'tldts';
import { ioRedis } from '@post0/nestjs-libraries/redis/redis.service';
import {
  DataforseoError,
  DataforseoService,
} from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { OpenaiService } from '@post0/nestjs-libraries/openai/openai.service';
import { SiteCheckService } from '@post0/nestjs-libraries/site-check/site-check.service';
import {
  answerProse,
  brandKey,
  domainStem,
  markdownToText,
  matchBrands,
  otherBrands,
} from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';
import { siteKind } from '@post0/nestjs-libraries/database/prisma/seo/seo.summary';
import { seoOpenToAll } from '@post0/nestjs-libraries/database/prisma/seo/seo.orgs';
import {
  AI_RECOMMEND_BRAND_MAX,
  aiRecommendBrand,
  AiRecommendDto,
  aiRecommendHost,
  aiRecommendOwnNames,
  aiRecommendQuestionProblem,
  AiRecommendResult,
  AI_RECOMMEND_SHARED_SITE,
  aiRecommendSharedSite,
  aiRecommendStem,
  aiRecommendText,
  aiRecommendTextProblem,
} from '@post0/nestjs-libraries/dtos/ai-recommend/ai.recommend.dto';

// long enough for a shared link to be opened
const KEPT_SECONDS = 24 * 3600;
// longer than the live answer and the model that reads it
const RUN_SECONDS = 180;
const DAILY_CAP = 200;
const EXCERPT_LENGTH = 700;
const MAX_SOURCES = 10;
const UNAVAILABLE =
  'This check is not available right now. Please try again later.';
// signing up to check more is offered only where that feature is anyone's
const usedUp = () =>
  `The free checks for today are used up. Come back tomorrow${
    seoOpenToAll() ? ', or sign up to check your own questions' : ''
  }.`;
const GONE =
  'This result is no longer kept. Results last a day. Run the check again.';

// as the answer stands, so it can be read again for another name
type Answered = {
  brand: string;
  answer: string;
  sources: string[];
  // as the model listed them, null when it could not
  names: string[] | null;
};

// What was said to a question. The site is never sent, so one paid answer
// serves every site that asks the same
type Said = Pick<Answered, 'answer' | 'sources' | 'names'> & {
  askedAt: string;
};

type Kept = {
  id: string;
  site: string;
  question: string;
  checkedAt: string;
  // on a shared site the typed name is who the check is for, from the start
  brand?: string;
} & ({ status: 'pending' | 'failed' } | ({ status: 'done' } & Answered));

const labelOf = (domain: string) =>
  parse(domain, { allowPrivateDomains: true }).domainWithoutSuffix || domain;

// What the site is called: the part of its title that spells its address, or
// else the address's own name. "getacme.com" and "acmeapp.com" are Acme
const brandFrom = (domain: string, title: string) => {
  const label = labelOf(domain);
  const wanted = [label, aiRecommendStem(label)]
    .concat(domain)
    .map(brandKey)
    .filter((key) => key.length >= 3);
  const said = title
    .split(/\s*[|–—·•:]\s*|\s+-\s+/)
    .map((part) => part.trim())
    .find(
      (part) =>
        part.length <= AI_RECOMMEND_BRAND_MAX && wanted.includes(brandKey(part))
    );
  return said || upperFirst(domainStem(domain) || '') || domain;
};

// a weekday or a month takes a capital wherever it stands
const ALWAYS_CAPITAL =
  /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/i;
// what stands before the first word of a line or a sentence
const OPENS_SENTENCE = /(^|[\n.!?:•|])[\s"'“‘([*_>#-]*$/;

// where a one-word name is written with a capital, as names are
const capitals = (answer: string, name: string) => {
  const prose = answerProse(answer);
  const written = /\p{Lu}/u.test(name) ? name : upperFirst(name);
  const found = Array.from(
    prose.matchAll(
      new RegExp(
        `(?<![\\p{L}\\p{M}\\p{N}_])${written.replace(
          /[.*+?^${}()|[\]\\]/g,
          '\\$&'
        )}(?![\\p{L}\\p{M}\\p{N}_])`,
        'gu'
      )
    ),
    (match) => match.index!
  );
  const inside = found.find(
    (at) => !OPENS_SENTENCE.test(prose.slice(Math.max(0, at - 40), at))
  );
  return { first: inside ?? found[0], inside: inside !== undefined };
};

// Whether the answer means the brand, for a one-word name made from the
// address: "post later" does not name Later. null when nothing can tell
const meant = (
  answer: string,
  names: string[] | null,
  brand: string,
  site: string
) => {
  const ours = [brand, site].map(brandKey);
  const listed = names?.some((name) =>
    [name, name.split(/\s+/)[0]].some((said) => ours.includes(brandKey(said)))
  );
  const [address] = matchBrands(answer, [], [{ name: site, own: true }]);
  if (
    listed ||
    address.mentioned ||
    (!ALWAYS_CAPITAL.test(brand) && capitals(answer, brand).inside)
  ) {
    return true;
  }
  return names ? false : null;
};

// the answer is not ours to give away whole
const excerptOf = (answer: string) => {
  const text = markdownToText(answer)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (text.length <= EXCERPT_LENGTH) {
    return text;
  }
  const head = text.slice(0, EXCERPT_LENGTH);
  const space = Math.max(head.lastIndexOf(' '), head.lastIndexOf('\n'));
  return `${(space > 0 ? head.slice(0, space) : head)
    .replace(/[\uD800-\uDBFF]$/, '')
    .trimEnd()}…`;
};

const view = (kept: Kept, typed?: string): AiRecommendResult => {
  const { id, site, question, checkedAt } = kept;
  // a shared host is nobody's own site
  const shared = aiRecommendSharedSite(site);
  const given = aiRecommendBrand(typed) || (shared ? kept.brand! : '');
  const brand =
    given || (kept.status === 'done' ? kept.brand : brandFrom(site, ''));
  const base = { id, site, brand, question, checkedAt };

  if (kept.status !== 'done') {
    // a run the server stopped in the middle of never ends by itself
    const late =
      Date.now() - Date.parse(checkedAt) > RUN_SECONDS * 1000 &&
      kept.status === 'pending';
    return {
      ...base,
      status: late ? 'failed' : kept.status,
      named: false,
      cited: false,
      brands: [],
      sources: [],
      excerpt: '',
    };
  }

  const own = { name: brand, domain: shared ? undefined : site, own: true };
  const [match] = matchBrands(
    kept.answer,
    kept.sources.map((domain) => ({ domain })),
    [own]
  );
  // a name the visitor typed is taken at their word
  const named =
    match.mentioned &&
    (given || /\s/.test(brand)
      ? true
      : meant(kept.answer, kept.names, brand, site));
  const listed =
    kept.names &&
    matchBrands(
      kept.answer,
      [],
      [
        own,
        ...otherBrands(kept.answer, kept.names, [own]).map((name) => ({
          name,
          own: false,
        })),
      ]
    );

  return {
    ...base,
    status: 'done',
    named,
    cited: match.cited,
    brands:
      listed &&
      sortBy(
        listed.filter((p) => p.mentioned && (!p.own || named)),
        // a word used before the name does not move the name up
        (p) =>
          (p.own && !/\s/.test(brand)
            ? capitals(kept.answer, brand).first
            : undefined) ?? p.firstMention
      ).map(({ name, own }) => ({ name, own })),
    sources: kept.sources
      .slice(0, MAX_SOURCES)
      .map((domain) => ({ domain, kind: siteKind(domain, shared ? '' : site) })),
    excerpt: excerptOf(kept.answer),
  };
};

const recordKey = (id: string) => `aiRecommend:${id}`;
const lockKey = (id: string) => `aiRecommend:lock:${id}`;
const saidKey = (question: string) =>
  `aiRecommendAnswer:${createHash('sha256')
    .update(question.toLowerCase())
    .digest('hex')}`;

// The free "does ChatGPT recommend you" tool on the site. It is open to anyone
// and every new question is paid for
@Injectable()
export class AiRecommendService {
  constructor(
    private _siteCheckService: SiteCheckService,
    private _dataforseoService: DataforseoService,
    private _openAi: OpenaiService
  ) {}

  static enabled() {
    return process.env.POST0_AI_RECOMMEND_ENABLED === 'true';
  }

  private assertEnabled() {
    if (!AiRecommendService.enabled()) {
      throw new HttpException('Not found', 404);
    }
  }

  // new questions everyone together may ask in a UTC day
  private dailyCap() {
    const set = process.env.POST0_AI_RECOMMEND_DAILY_CAP;
    const cap = set ? Number(set) : DAILY_CAP;
    return Number.isInteger(cap) && cap >= 0 ? cap : DAILY_CAP;
  }

  private async read(id: string): Promise<Kept | null> {
    const kept = await ioRedis.get(recordKey(id));
    return kept ? JSON.parse(kept) : null;
  }

  private save(kept: Kept) {
    return ioRedis.set(
      recordKey(kept.id),
      JSON.stringify(kept),
      'EX',
      KEPT_SECONDS
    );
  }

  // returns the counter a check that was never billed is taken back from
  private async countToday() {
    const counter = `aiRecommendDay:${new Date().toISOString().slice(0, 10)}`;
    const count = await ioRedis.incr(counter);
    await ioRedis.expire(counter, 2 * 24 * 3600);
    if (count > this.dailyCap()) {
      await ioRedis.decr(counter);
      throw new HttpException(usedUp(), 429);
    }
    return counter;
  }

  // a paid call. Its answer is kept for the question when it is whole
  private async ask(id: string, question: string) {
    const answer = await this._dataforseoService.liveAiAnswer(
      'chatgpt',
      question
    );
    if (answer.state !== 'answered') {
      return { cost: answer.cost };
    }

    const names = await this._openAi
      .listRecommendedBrands(answer.answer, [])
      .catch((err): null => {
        console.error(`AI recommend ${id}: no brands listed:`, err);
        return null;
      });
    const said: Said = {
      answer: answer.answer,
      sources: uniq(answer.citations.map((p) => aiRecommendHost(p.domain))),
      names,
      askedAt: new Date().toISOString(),
    };
    if (names) {
      await ioRedis.set(
        saidKey(question),
        JSON.stringify(said),
        'EX',
        KEPT_SECONDS
      );
    }
    return said;
  }

  private async run(
    { id, site, question, brand }: Kept,
    // already paid for by an earlier check, or else null
    known: Said | null,
    // the day's counter this check was counted in, when it is paid for
    counter?: string
  ) {
    // the day's slot comes back only when the call is known to have cost nothing
    const failed = async (free: boolean) => {
      await this.save({
        id,
        site,
        question,
        brand,
        checkedAt: new Date().toISOString(),
        status: 'failed',
      });
      if (free && counter) {
        await ioRedis.decr(counter);
      }
    };

    try {
      const [said, title] = await Promise.all([
        known || this.ask(id, question),
        // for the name only, so a page that cannot be read stops nothing. A
        // name already typed needs none
        brand
          ? ''
          : this._siteCheckService
              .check(site)
              .then((result) => result.seen.title)
              .catch(() => ''),
      ]);
      if (!('answer' in said)) {
        await failed(!said.cost);
        return;
      }

      const { askedAt, ...answered } = said;
      await this.save({
        id,
        site,
        question,
        checkedAt: askedAt,
        status: 'done',
        brand: brand || brandFrom(site, title),
        ...answered,
      });
    } catch (err) {
      console.error(`AI recommend ${id} failed:`, err);
      await failed(err instanceof DataforseoError && err.free);
    } finally {
      await ioRedis.del(lockKey(id));
    }
  }

  // what is asked, in its one spelling, and where its result is kept
  private parse({ site, question, brand }: AiRecommendDto) {
    const domain = aiRecommendHost(
      this._siteCheckService.address(site).hostname
    );
    const shared = aiRecommendSharedSite(domain);
    const called = aiRecommendBrand(brand);
    const problem =
      (brand && aiRecommendTextProblem(brand)) ||
      (shared && !called ? AI_RECOMMEND_SHARED_SITE : null) ||
      aiRecommendQuestionProblem(
        question,
        // the host's name is not the visitor's, sellers may well ask about it
        aiRecommendOwnNames(shared ? '' : labelOf(domain), called)
      );
    if (problem) {
      throw new HttpException(problem, 400);
    }
    const asked = aiRecommendText(question);
    const id = createHash('sha256')
      .update(
        [domain, asked, ...(shared ? [called] : [])].join('\n').toLowerCase()
      )
      .digest('hex')
      .slice(0, 32);
    return { domain, shared, called, asked, id };
  }

  // Whether asking this costs nothing, so the limit on asking passes it by.
  // The body has not been validated yet
  async keeps(body: AiRecommendDto) {
    try {
      this.assertEnabled();
      return (await this.read(this.parse(body).id))?.status === 'done';
    } catch {
      return false;
    }
  }

  // Answers at once. The page asks again until the check is over
  async start(request: AiRecommendDto) {
    this.assertEnabled();
    const { domain, shared, called, asked, id } = this.parse(request);
    const { brand } = request;

    const known = await this.read(id);
    if (known?.status === 'done') {
      return view(known, brand);
    }
    if (!this._dataforseoService.enabled() || !process.env.OPENAI_API_KEY) {
      throw new HttpException(UNAVAILABLE, 503);
    }

    const pending: Kept = {
      id,
      site: domain,
      question: asked,
      checkedAt: new Date().toISOString(),
      status: 'pending',
      ...(shared && { brand: called }),
    };
    // one press asks, any other one waits for it
    if (!(await ioRedis.set(lockKey(id), '1', 'EX', RUN_SECONDS, 'NX'))) {
      return view(pending, brand);
    }

    let said: Said | null;
    let counter: string | undefined;
    try {
      // the one that held the lock may have finished since we looked
      const finished = await this.read(id);
      if (finished?.status === 'done') {
        await ioRedis.del(lockKey(id));
        return view(finished, brand);
      }
      const earlier = await ioRedis.get(saidKey(asked));
      said = earlier ? JSON.parse(earlier) : null;
      counter = said ? undefined : await this.countToday();
      await this.save(pending);
    } catch (err) {
      await ioRedis.del(lockKey(id));
      throw err;
    }

    // not waited for: a live answer can take longer than a request may
    this.run(pending, said, counter).catch((err) =>
      console.error(`AI recommend ${id} was not saved:`, err)
    );
    return view(pending, brand);
  }

  async get(id: string, brand?: string) {
    this.assertEnabled();
    const kept = /^[a-f0-9]{32}$/.test(id) ? await this.read(id) : null;
    if (!kept) {
      throw new HttpException(GONE, 404);
    }
    return view(kept, brand);
  }
}
