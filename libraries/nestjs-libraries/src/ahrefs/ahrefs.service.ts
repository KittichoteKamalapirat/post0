import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { bareDomain } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// the most one call can ask about
export const AHREFS_MAX_TARGETS = 1000;
// adding a website waits for it inside a request
const TIMEOUT = 15 * 1000;

// status is the HTTP status, 0 when nothing came back. retryAfter is how many
// seconds the answer asked us to wait
export class AhrefsError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfter?: number
  ) {
    super(message);
    this.name = 'AhrefsError';
  }
}

// Retry-After comes as a number of seconds or as a date
const secondsToWait = (header: string | null) => {
  if (!header) {
    return undefined;
  }
  const seconds = /^\d+$/.test(header)
    ? Number(header)
    : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return seconds > 0 ? seconds : undefined;
};

const Answer = z.object({
  domain_rating: z.object({ targets: z.array(z.unknown()) }),
});

// the shape is only in their docs, so a number written as text is taken too
const Rating = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .pipe(z.number().min(0).max(100));

@Injectable()
export class AhrefsService {
  enabled() {
    return !!process.env.AHREFS_API_KEY;
  }

  // Domain Rating, 0 to 100, of each domain the answer has a number for, from
  // one free call. A domain it leaves out has no number today
  async domainRatings(domains: string[]) {
    const host = process.env.AHREFS_URL || 'https://api.ahrefs.com';
    let response: Response;
    try {
      response = await fetch(`${host}/v3/public/domain-rating-free`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.AHREFS_API_KEY}`,
          'Content-Type': 'application/json',
        },
        // named, so that a newer rating does not make the trend jump
        body: JSON.stringify({ targets: domains, version: 'dr3' }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
    } catch (err) {
      // not the message, which can quote a header
      throw new AhrefsError(`Ahrefs: ${(err as Error).name}`, 0);
    }
    if (!response.ok) {
      throw new AhrefsError(
        `Ahrefs answered ${response.status}`,
        response.status,
        secondsToWait(response.headers.get('retry-after'))
      );
    }

    const answer = Answer.safeParse(await response.json().catch(() => null));
    if (!answer.success) {
      throw new AhrefsError(
        'Ahrefs answered in a shape that is not known',
        response.status
      );
    }

    const { targets } = answer.data.domain_rating;
    const asked = new Set(domains);
    const came = new Set<string>();
    const ratings = new Map<string, number>();
    let unread = 0;
    // each is read on its own, so that one odd entry does not lose the rest
    for (const item of targets) {
      const { target, domain_rating } = Object(item) as Record<string, unknown>;
      // it can write a website back in another form than it was asked
      const domain =
        typeof target === 'string'
          ? (bareDomain({ value: target }) as string)
          : '';
      if (asked.has(domain)) {
        came.add(domain);
      }
      // they have no number for this one
      if (domain_rating === undefined || domain_rating === null) {
        continue;
      }
      const rating = Rating.safeParse(domain_rating);
      if (!rating.success || !domain) {
        unread++;
      } else if (asked.has(domain)) {
        ratings.set(domain, rating.data);
      }
    }
    // every website would quietly get no number, should the shape be another
    if (unread || !came.size) {
      console.warn(
        `Ahrefs: could not read ${unread} of ${targets.length} entries, ${came.size} of ${asked.size} websites asked came back`
      );
    }
    return ratings;
  }
}
