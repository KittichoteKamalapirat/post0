// Cases adapted from OpenSEO (MIT), Copyright (c) 2026 Ben Senescu, see OPENSEO-LICENSE
import { Brand, matchBrands } from './seo.matching';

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
      matchBrands('Rival beats Acme.', [], [
        { name: 'Acme', domain: 'acme.com', own: true },
        { name: 'Rival', own: false },
        { name: 'Ghost', domain: 'ghost.io', own: false },
      ])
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
