// Cases adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see OPENSEO-LICENSE
import {
  markdownToText,
  Brand,
  matchBrands,
  otherBrands,
} from './seo.matching';

const brand: Brand = { name: 'OpenSEO', domain: 'openseo.so', own: true };

const match = (answer: string, cited: string[] = [], of: Brand = brand) =>
  matchBrands(
    answer,
    cited.map((domain) => ({ domain })),
    [of]
  )[0];

describe('brand mentions', () => {
  it.each([
    ['OpenSEO is an open-source toolkit.', 0],
    ["OpenSEO's MCP supports research.", 0],
    ['Try openseo.so for audits.', 4],
    ['We like OPENSEO.', 8],
    ['OpenSEOsomething and MyOpenSEO are different names.', null],
    ['Links: https://openseo.so/OpenSEO and www.openseo.so/OpenSEO', null],
    ['Email OpenSEO@example.com or help@openseo.so.', null],
    ['An unrelated toolkit has similar features.', null],
  ])('%s', (answer, firstMention) => {
    expect(match(answer)).toMatchObject({
      mentioned: firstMention !== null,
      firstMention,
    });
  });

  it.each([
    ['acmeride.com', true],
    ['shop.acmeride.com', false],
  ])('bare name mentions a brand named %s: %s', (domain, mentioned) => {
    expect(
      match('- [Acmeride](https://www.acmeride.com/): Connects directly.', [], {
        name: domain,
        domain,
        own: true,
      }).mentioned
    ).toBe(mentioned);
  });

  it('does not take the first label of a subdomain for a name', () => {
    expect(
      match('Visit any shop.', [], {
        name: 'Acme Store',
        domain: 'shop.acme.com',
        own: true,
      }).mentioned
    ).toBe(false);
  });

  it.each([
    ['Cup of Joe', 'coffee.com', 'The best coffee is grown high up.'],
    ['Go Rentals', 'go.com', 'Check the price before you go to the desk.'],
  ])('does not name %s for the word in its domain %s', (name, domain, text) => {
    const of: Brand = { name, domain, own: true };

    expect(match(text, [], of).mentioned).toBe(false);
    expect(match(`Try ${name} or ${domain}.`, [], of).mentioned).toBe(true);
  });

  it.each(['Acme Ride', 'acme-ride', 'AcmeRide.com'])(
    'finds %s written as one word, which its domain spells',
    (name) => {
      expect(
        match('Try Acmeride today.', [], {
          name,
          domain: 'acmeride.com',
          own: true,
        }).mentioned
      ).toBe(true);
    }
  );

  it.each([
    ["McDonald's", 'Go to McDonald\u2019s today.'],
    ['McDonald\u2019s', "Go to McDonald's today."],
    ["McDonald's", 'Go to McDonald\u2018s today.'],
  ])('reads either apostrophe in %s', (name, text) => {
    expect(match(text, [], { name, own: true }).firstMention).toBe(6);
  });

  it('reads the label of a link but not a source marker', () => {
    expect(match('Use [OpenSEO](https://example.com/a).').mentioned).toBe(true);
    expect(
      match('Use it.[openseo.so](https://openseo.so/blog) [[1]](https://x.io/)')
        .mentioned
    ).toBe(false);
  });

  it('does not count the alt text or address of an image', () => {
    expect(match('![OpenSEO](https://cdn.io/openseo.png) Hi').mentioned).toBe(
      false
    );
  });

  it('matches both ways of writing an accent, not the letter without it', () => {
    const cafe: Brand = { name: 'Cafe\u0301 Uno', own: false };
    expect(match('Go to Caf\u00e9 Uno.', [], cafe).firstMention).toBe(6);
    expect(match('Go to Cafe\u0301   Uno.', [], cafe).firstMention).toBe(6);
    expect(match('Go to Cafe Uno.', [], cafe).mentioned).toBe(false);
    expect(
      match('Go to Caf\u00e9.', [], { name: 'Cafe', own: false }).mentioned
    ).toBe(false);
  });

  it('takes a name with regex characters as written', () => {
    const tools: Brand = { name: 'C++ Tools (Pro)', own: false };
    expect(match('Try C++ Tools (Pro) today.', [], tools).mentioned).toBe(true);
    expect(match('Try C Tools Pro today.', [], tools).mentioned).toBe(false);
  });

  it('matches every brand given, in order', () => {
    expect(
      matchBrands(
        'Rival beats Acme.',
        [],
        [
          { name: 'Acme', domain: 'acme.com', own: true },
          { name: 'Rival', own: false },
          { name: 'Ghost', domain: 'ghost.io', own: false },
        ]
      )
    ).toEqual([
      {
        name: 'Acme',
        domain: 'acme.com',
        own: true,
        mentioned: true,
        cited: false,
        firstMention: 12,
      },
      {
        name: 'Rival',
        domain: undefined,
        own: false,
        mentioned: true,
        cited: false,
        firstMention: 0,
      },
      {
        name: 'Ghost',
        domain: 'ghost.io',
        own: false,
        mentioned: false,
        cited: false,
        firstMention: null,
      },
    ]);
  });

  it('strips indented list marks and headings on their own lines only', () => {
    const list = '## OpenSEO\n\n  - **OpenSEO** is one.\n\t* so is this';

    expect(match(list).firstMention).toBe(0);
    expect(match('One\n\n  + OpenSEO').firstMention).toBe(7);
  });

  it.each([
    ['letters', 'a'.repeat(100000)],
    ['open brackets', '['.repeat(100000)],
    ['open images', '!['.repeat(50000)],
    ['blank lines', '\n'.repeat(100000)],
    ['images without an end', '![]('.repeat(50000)],
    ['links without an end', '[a](https://'.repeat(20000)],
  ])('reads a very long run of %s quickly', (_, text) => {
    const started = Date.now();

    expect(match(`${text} OpenSEO`).mentioned).toBe(true);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('brand citations', () => {
  it.each(['openseo.so', 'docs.openseo.so'])(
    'counts a cited page on %s',
    (host) => {
      expect(match('Other tools.', [host])).toMatchObject({
        mentioned: false,
        cited: true,
      });
    }
  );

  it.each(['openseo.so.evil.example', 'notopenseo.so', 'openseo.com'])(
    'does not count %s',
    (host) => {
      expect(match('Other tools.', [host]).cited).toBe(false);
    }
  );
});

describe('brands an answer recommends besides the known ones', () => {
  const known: Brand[] = [
    { name: 'Acme', domain: 'acme.com', own: true },
    { name: 'Caf\u00e9 Uno', domain: 'uno.io', own: false },
  ];
  const names = (answer: string, listed: unknown[], of = known) =>
    otherBrands(answer, listed, of);

  it('keeps what the answer says, in the order it says it', () => {
    expect(
      names('Try **Buffer** first, then [Later](https://later.com/).', [
        'Later',
        'Buffer',
      ])
    ).toEqual(['Buffer', 'Later']);
  });

  it('does not take a name the answer never says', () => {
    expect(
      names('Buffers are full. See https://hootsuite.com/plans.', [
        'Buffer',
        'Hootsuite',
        'Invented Co',
      ])
    ).toEqual([]);
  });

  it.each(['Acme', 'ACME', 'acme.com', 'A.c.m.e'])(
    'leaves out the own brand written %s',
    (name) => {
      expect(names(`Use ${name}.`, [name])).toEqual([]);
    }
  );

  it.each(['Cafe Uno', 'CAF\u00c9-UNO', 'uno.io'])(
    'leaves out a listed rival written %s',
    (name) => {
      expect(names(`Use ${name}.`, [name])).toEqual([]);
    }
  );

  // a short or long form of a known name is that brand, not one named instead
  it.each([
    ['Blue Bottle Coffee', 'Blue Bottle'],
    ['Acme', 'Acme Pro'],
    ['Hootsuite Inc', 'Hootsuite'],
    ['Hootsuite', 'HOOTSUITE Inc.'],
  ])('knows %s when the answer says %s', (name, said) => {
    expect(names(`Use ${said}.`, [said], [{ name, own: true }])).toEqual([]);
    expect(names(`Use ${said}.`, [said], [{ name, own: false }])).toEqual([]);
  });

  it.each([
    ['Blue Bottle Coffee', 'Blue Apron'],
    ['Blue Bottle Coffee', 'Bottle Coffee'],
    ['Acme', 'Acmelia'],
  ])('tells %s from %s', (name, said) => {
    expect(names(`Use ${said}.`, [said], [{ name, own: true }])).toEqual([
      said,
    ]);
  });

  it.each(['Acme', 'ACME'])(
    'takes %s for the brand of acme.com whatever its name is',
    (said) => {
      const of = [{ name: 'The Anvil Company', domain: 'acme.com', own: true }];

      expect(names(`Use ${said}.`, [said], of)).toEqual([]);
    }
  );

  it('counts a name once however it is accented or punctuated', () => {
    expect(
      names('Zo\u00eb Post or Zoe-Post or ZOE POST.', [
        'Zo\u00eb Post',
        'Zoe-Post',
        'ZOE POST',
      ])
    ).toEqual(['Zo\u00eb Post']);
  });

  it('takes the spelling the answer uses when another one is listed first', () => {
    expect(names('Use Zo\u00eb.', ['Zoe', 'Zo\u00eb'])).toEqual(['Zo\u00eb']);
  });

  it('keeps vowel marks that tell two names apart', () => {
    const thai = ['\u0e01\u0e34\u0e19', '\u0e01\u0e31\u0e19'];
    expect(names(thai.join(' '), thai, [])).toEqual(thai);
  });

  it('keeps at most 15 names of at most 80 characters', () => {
    const many = Array.from({ length: 20 }, (_, i) => `Tool${i}x`);
    const long = 'L'.repeat(81);

    expect(names(`${long} ${many.join(', ')}`, [long, ...many])).toEqual(
      many.slice(0, 15)
    );
  });

  // every name is searched for in the answer, on the server's only thread
  it('looks at no more than 50 of the names the model sends', () => {
    const made = Array.from({ length: 50 }, (_, i) => `Absent${i}`);

    expect(names('Use Buffer.', [...made, 'Buffer'])).toEqual([]);
    expect(names('Use Buffer.', [...made.slice(1), 'Buffer'])).toEqual([
      'Buffer',
    ]);
  });

  it('ignores anything that is not a name', () => {
    expect(
      names('A 1 true null', [null, 1, true, {}, '', '  ', 'A', '...'])
    ).toEqual([]);
  });
});

// seen in real ChatGPT answers through the API
describe('an answer shown as plain text', () => {
  it('has no escaped dots and no rule lines', () => {
    expect(
      markdownToText(
        'My pick is Metricool\\.\n\n1\\. Metricool\n\n(Best overall)\n\n---\n\n2\\. Buffer\n\nA\\-B is 3 \\* 4'
      )
    ).toBe(
      'My pick is Metricool.\n\n1. Metricool\n\n(Best overall)\n\n2. Buffer\n\nA-B is 3 * 4'
    );
  });

  it('has no escaped colon or other escaped punctuation', () => {
    expect(markdownToText('Options for 2026\\: A \\& B, 50\\% off')).toBe(
      'Options for 2026: A & B, 50% off'
    );
  });

  it('keeps a real backslash in a path', () => {
    expect(markdownToText('Open C:\\Users\\me')).toBe('Open C:\\Users\\me');
  });
});
