import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { bareDomain } from '@post0/nestjs-libraries/dtos/seo/seo.dto';

// the most one call can ask about
export const AHREFS_MAX_TARGETS = 1000;
// adding a website waits for it inside a request
const TIMEOUT = 15 * 1000;

// status is the HTTP status, 0 when nothing came back
export class AhrefsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'AhrefsError';
  }
}

const Answer = z.object({
  domain_rating: z.object({ targets: z.array(z.unknown()) }),
});

// each is read on its own, so that one odd entry does not lose the rest
const Rated = z.object({
  target: z.string(),
  domain_rating: z.number().min(0).max(100),
});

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
        response.status
      );
    }

    const answer = Answer.safeParse(await response.json().catch(() => null));
    if (!answer.success) {
      throw new AhrefsError(
        'Ahrefs answered in a shape that is not known',
        response.status
      );
    }

    const ratings = new Map<string, number>();
    for (const item of answer.data.domain_rating.targets) {
      const rated = Rated.safeParse(item);
      if (!rated.success) {
        continue;
      }
      // it can write a website back in another form than it was asked
      const domain = bareDomain({ value: rated.data.target }) as string;
      if (domains.includes(domain)) {
        ratings.set(domain, rated.data.domain_rating);
      }
    }
    return ratings;
  }
}
