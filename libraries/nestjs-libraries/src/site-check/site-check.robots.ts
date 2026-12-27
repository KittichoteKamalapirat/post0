type Rule = { allow: boolean; path: string };

export type Robots = {
  groups: { agents: string[]; rules: Rule[] }[];
  sitemaps: string[];
};

// The file comes from a stranger, and every rule is held against the path
const MAX_RULES = 5000;
const MAX_PATH = 1000;

// "/café" and "/caf%c3%a9" are the same path
const samePath = (path: string) =>
  path
    .slice(0, MAX_PATH)
    .replace(/[^ -~]/gu, (letter) =>
      Buffer.from(letter).reduce(
        (all, byte) => `${all}%${byte.toString(16)}`,
        ''
      )
    )
    .replace(/%[0-9a-f]{2}/gi, (code) => code.toUpperCase());

// Reads a robots.txt the way RFC 9309 describes it
export const readRobots = (text: string): Robots => {
  const robots: Robots = { groups: [], sitemaps: [] };
  let group: Robots['groups'][number] | undefined;
  let namingAgents = false;
  let rules = 0;

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const line = raw.split('#', 1)[0];
    const colon = line.indexOf(':');
    if (colon < 0) {
      continue;
    }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();

    if (key === 'sitemap') {
      robots.sitemaps.push(value);
    } else if (key === 'user-agent') {
      if (!group || !namingAgents) {
        group = { agents: [], rules: [] };
        robots.groups.push(group);
      }
      // "GPTBot/1.4" means GPTBot
      group.agents.push(
        value === '*' ? value : /^[a-z_-]*/i.exec(value)[0].toLowerCase()
      );
      namingAgents = true;
    } else if (key === 'allow' || key === 'disallow') {
      namingAgents = false;
      // an empty rule matches nothing
      if (group && value && rules < MAX_RULES) {
        rules++;
        group.rules.push({ allow: key === 'allow', path: samePath(value) });
      }
    }
  }
  return robots;
};

// `*` stands for anything and a last `$` for the end of the path. No regular
// expression: the pattern comes from a stranger's site.
const matches = (pattern: string, path: string) => {
  const toTheEnd = pattern.endsWith('$');
  const [first, ...rest] = (toTheEnd ? pattern.slice(0, -1) : pattern).split(
    '*'
  );
  if (!path.startsWith(first)) {
    return false;
  }
  let at = first.length;
  for (const [index, part] of rest.entries()) {
    if (toTheEnd && index === rest.length - 1) {
      return path.length - part.length >= at && path.endsWith(part);
    }
    const found = path.indexOf(part, at);
    if (found < 0) {
      return false;
    }
    at = found + part.length;
  }
  return !toTheEnd || at === path.length;
};

export const isAllowed = (robots: Robots, bot: string, path: string) => {
  const wanted = samePath(path);
  const rulesFor = (agent: string) =>
    robots.groups.filter((group) => group.agents.includes(agent));
  const named = rulesFor(bot.toLowerCase());
  const rules = (named.length ? named : rulesFor('*')).flatMap(
    (group) => group.rules
  );

  // The longest rule that fits wins, and allow wins a tie
  const winner = rules
    .filter((rule) => matches(rule.path, wanted))
    .reduce<Rule | undefined>(
      (best, rule) =>
        !best ||
        rule.path.length > best.path.length ||
        (rule.path.length === best.path.length && rule.allow)
          ? rule
          : best,
      undefined
    );
  return winner?.allow ?? true;
};
