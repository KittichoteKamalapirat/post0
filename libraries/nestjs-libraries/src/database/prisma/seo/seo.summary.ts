import { countBy, uniq } from 'lodash';
import type { AiCitation } from '@post0/nestjs-libraries/dataforseo/dataforseo.service';
import { BrandMatch } from '@post0/nestjs-libraries/database/prisma/seo/seo.matching';

type Answered = { status: string; brands: BrandMatch[] };

// named means the answer says the name. A page of theirs used as a source is
// counted apart, as cited
const isNamed = (brand?: BrandMatch) => !!brand?.mentioned;

// only answered questions count: an assistant that said nothing is no verdict
export const tally = (answers: Answered[]) => {
  const answered = answers.filter((a) => a.status === 'answered');
  const own = answered.map((a) => a.brands.find((b) => b.own));
  return {
    answered: answered.length,
    named: own.filter(isNamed).length,
    cited: own.filter((b) => b?.cited).length,
  };
};

export const summarize = (
  answers: (Answered & { engine: string; citations: AiCitation[] })[],
  competitors: { name: string }[]
) => {
  const answered = answers.filter((a) => a.status === 'answered');
  const domains = countBy(
    answered.flatMap((a) => uniq(a.citations.map((c) => c.domain)))
  );

  return {
    overall: tally(answers),
    engines: uniq(answers.map((a) => a.engine)).map((engine) => ({
      engine,
      ...tally(answers.filter((a) => a.engine === engine)),
    })),
    rivals: competitors.map(({ name }) => ({
      name,
      named: answered.filter((a) =>
        a.brands.some((b) => !b.own && b.name === name && isNamed(b))
      ).length,
    })),
    domains: Object.entries(domains)
      .map(([domain, count]) => ({ domain, count }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
      .slice(0, 10),
  };
};
