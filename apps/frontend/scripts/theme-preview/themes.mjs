// Turns each open-design token file in ./open-design into a Postiz theme.
// open-design: https://github.com/nexu-io/open-design (Apache-2.0),
// design-systems/<name>/tokens.css at 87a4f91c.
// Usage: node themes.mjs  (writes out/themes/<name>.css)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// Brand faces are proprietary, so each theme loads the closest Google Font.
// `btn` is the filled-button colour: white text sits on it, so it must be dark
// enough even where the brand accent is not.
export const themes = {
  default: { label: 'Default', font: 'Inter' },
  airbnb: { label: 'Airbnb', font: 'Nunito Sans', canvas: '#f7f7f7' },
  apple: { label: 'Apple', canvas: '#f5f5f7', inner: '#ffffff' },
  notion: { label: 'Notion', font: 'Inter', canvas: '#f7f6f3' },
  clay: { label: 'Clay', font: 'Nunito' },
  cal: { label: 'Cal', font: 'Inter', heading: 'Cal Sans', canvas: '#f4f4f5', btn: '#111111' },
  vercel: { label: 'Vercel', font: 'Geist', canvas: '#fafafa', btn: '#171717' },
  cursor: { label: 'Cursor', font: 'Inter Tight', btn: '#26251e' },
  stripe: { label: 'Stripe', font: 'Inter', canvas: '#f6f9fc' },
  shopify: { label: 'Shopify', font: 'Inter', heading: 'Inter Tight', dark: true, btn: '#008060' },
};

const tokensOf = (name) => {
  const css = readFileSync(new URL(`./open-design/${name}.css`, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const root = css.match(/:root\s*\{([\s\S]*?)\n\}/)[1];
  const tokens = Object.fromEntries(
    [...root.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [k, v.replace(/\s+/g, ' ').trim()])
  );
  const resolve = (v) => v.replace(/var\((--[\w-]+)\)/g, (_, k) => resolve(tokens[k]));
  return (k) => resolve(tokens[k]);
};

const channels = (color) => {
  const hex = color.match(/^#([0-9a-f]{6})$/i);
  if (hex) return hex[1].match(/../g).map((h) => parseInt(h, 16));
  return color.match(/[\d.]+/g).slice(0, 3).map(Number);
};

const mix = (color, base, percent) => `color-mix(in oklab, ${color} ${percent}%, ${base})`;

const fontUrl = (families) =>
  `https://fonts.googleapis.com/css2?${families
    .map((f) => `family=${f.replace(/ /g, '+')}${f === 'Cal Sans' ? '' : ':wght@400;500;600;700'}`)
    .join('&')}&display=swap`;

export const themeCss = (name) => {
  const t = themes[name];
  const get = tokensOf(name);
  const fg = get('--fg');
  const canvas = t.canvas || get('--bg');
  const inner = t.inner || get('--surface');
  const muted = get('--muted');
  const accent = get('--accent');
  const line = get('--border');
  const soft = get('--border-soft');
  const raised = get('--elev-raised');
  const tone = (p) => mix(fg, inner, p);
  const families = [t.font, t.heading].filter(Boolean);
  const font = t.font ? `'${t.font}', ` : '';
  const md = get('--radius-md');
  // Shopify's pill radius is for buttons; on inputs and cards it reads as a bug.
  const sm = parseFloat(get('--radius-sm')) > 100 ? md : get('--radius-sm');
  const lg = get('--radius-lg');

  return `${families.length ? `@import url('${fontUrl(families)}');\n\n` : ''}/* ${t.label}, generated from open-design by scripts/theme-preview/themes.mjs. */
:root {
  --post0-ink: ${fg};
  --post0-muted: ${muted};
  --post0-accent: ${accent};
  --post0-canvas: ${canvas};
  --post0-line: ${line};
  --post0-hair: ${soft};
  --post0-hair-strong: ${line};
  --post0-fill: ${tone(5)};
  --post0-fill-strong: ${tone(9)};
  --post0-tint: ${tone(6)};
  --post0-row-hover: ${tone(3)};
  --post0-placeholder: ${get('--meta')};
  --post0-chevron: ${get('--meta')};

  --new-back-drop: ${t.dark ? '#000000' : fg};
  --new-settings: ${tone(5)};
  --new-sep: ${line};
  --new-bgColorInner: ${inner};
  --new-bgLineColor: ${tone(7)};
  --new-boxFocused: ${tone(6)};
  --new-textColor: ${channels(fg).join(' ')};
  --new-blockSeparator: ${tone(5)};
  --new-btn-simple: ${tone(5)};
  --new-btn-primary: ${t.btn || accent};
  --new-box-hover: ${tone(4)};
  --new-table-header: ${tone(3)};
  --new-big-strips: ${tone(3)};
  --new-col-color: ${tone(5)};
  --new-small-strips: ${fg};
  --menu-shadow: ${raised};
  --preview-box-shadow: ${raised};
  --popup-color: ${mix(t.dark ? '#000000' : fg, 'transparent', t.dark ? 60 : 28)};
  --color-secondary: ${inner};
  --color-third: ${inner};
  --color-input-text: ${muted};
  --linkedin-bg: ${inner};
  --facebook-bg: ${inner};
  --instagram-bg: ${inner};
  --youtube-bg: ${inner};
}

body {
  font-family: ${font}${get('--font-body')} !important;
  line-height: ${get('--leading-body')};
${t.dark ? `  color-scheme: dark;\n  color: ${fg};\n` : ''}
  h1, h2, h3, .text-\\[20px\\], .text-\\[24px\\], .text-\\[28px\\], .text-\\[32px\\] {
    font-family: ${t.heading ? `'${t.heading}', ` : font}${get('--font-display')};
  }

  .rounded-\\[4px\\], .rounded-\\[6px\\], .rounded-\\[8px\\] { border-radius: ${sm}; }
  .rounded-\\[10px\\], .rounded-\\[12px\\] { border-radius: ${md}; }
  .rounded-\\[16px\\], .rounded-\\[20px\\], .rounded-\\[24px\\] { border-radius: ${lg}; }
  .post0-page > .bg-newBgColorInner { border-radius: ${lg}; border-color: ${line}; }
${
  t.dark
    ? `
  /* Components hard-code white in places the light palette got away with. */
  .bg-white { background-color: ${inner}; }
  .text-black { color: ${fg}; }
  input, textarea, select { color: ${fg}; background-color: ${tone(5)}; }
`
    : ''
}}
`;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = new URL('./out/themes/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const name of Object.keys(themes)) {
    writeFileSync(new URL(`${name}.css`, dir), themeCss(name));
    console.log('wrote', name);
  }
}
