// Writes out/picker/: a page to compare every theme on every captured screen.
// Run capture.mjs into out/t/<theme> first (out/t/current for the live look).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { shots } from './shots.mjs';
import { themes } from './themes.mjs';

const out = new URL('./out/picker/', import.meta.url).pathname;
const columns = [
  { id: 'current', label: 'Current', note: 'Post0 Scandinavian, live today' },
  ...Object.entries(themes).map(([id, t]) => ({ id, label: t.label, note: `design/theme-${id}` })),
];

mkdirSync(`${out}img`, { recursive: true });
const images = {};
for (const c of columns) {
  for (const shot of shots) {
    const png = new URL(`./out/t/${c.id}/${shot.name}.png`, import.meta.url).pathname;
    if (!existsSync(png)) continue;
    const jpg = `img/${c.id}-${shot.name}.jpg`;
    const width = shot.viewport.width < 600 ? '600' : '1600';
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '--resampleWidth', width, png, '--out', `${out}${jpg}`], { stdio: 'ignore' });
    images[`${c.id}/${shot.name}`] = jpg;
  }
}

const data = {
  columns,
  shots: shots.map((s) => ({ name: s.name, title: s.title, phone: s.viewport.width < 600 })),
  images,
};

const html = `<title>Postiz Theme Picker</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap">
<style>
  /* Layout: sticky control bar, then a gallery that is either one theme across every screen or one screen across every theme. */
  :root {
    --bg: #f3f2ef; --panel: #ffffff; --ink: #1d1f21; --muted: #6a6d70; --line: #dedcd6; --accent: #1d1f21; --on-accent: #ffffff;
    --sans: 'Instrument Sans', -apple-system, system-ui, sans-serif; --mono: 'JetBrains Mono', ui-monospace, Menlo, monospace;
  }
  @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #151617; --panel: #1e2021; --ink: #ecebe8; --muted: #9a9c9e; --line: #2e3133; --accent: #ecebe8; --on-accent: #151617; color-scheme: dark } }
  :root[data-theme="dark"] { --bg: #151617; --panel: #1e2021; --ink: #ecebe8; --muted: #9a9c9e; --line: #2e3133; --accent: #ecebe8; --on-accent: #151617; color-scheme: dark }
  body { background: var(--bg); color: var(--ink); font: 15px/1.5 var(--sans); }
  body::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); z-index: 10; background: var(--bg); }
  .wrap { padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); max-width: 1680px; margin: 0 auto; }
  header { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 5; background: color-mix(in oklab, var(--bg) 92%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--line); }
  header .wrap { padding-block: 14px; display: grid; gap: 10px; }
  .top { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: baseline; justify-content: space-between; }
  h1 { font-size: 18px; font-weight: 600; margin: 0; text-wrap: balance; }
  .top p { margin: 0; color: var(--muted); font-size: 13px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .row > span { font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: .06em; min-width: 52px; }
  button { font: inherit; font-size: 13px; color: var(--ink); background: var(--panel); border: 1px solid var(--line); border-radius: 999px; padding: 5px 13px; cursor: pointer; }
  button[aria-pressed="true"] { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
  button:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
  main { padding-block: 20px 64px; display: grid; gap: 28px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); gap: 20px; }
  .grid.phones { grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); }
  figure { margin: 0; display: grid; gap: 6px; min-width: 0; }
  figcaption { display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; font-size: 14px; font-weight: 600; }
  figcaption code { font: 12px var(--mono); color: var(--muted); font-weight: 400; }
  figure img { width: 100%; height: auto; border-radius: 10px; border: 1px solid var(--line); background: var(--panel); cursor: zoom-in; display: block; }
  h2 { font-size: 15px; font-weight: 600; margin: 0 0 10px; }
  .missing { font-size: 13px; color: var(--muted); border: 1px dashed var(--line); border-radius: 10px; padding: 24px; text-align: center; }
  dialog { border: 0; padding: 0; background: transparent; max-width: 96vw; max-height: 96vh; }
  dialog::backdrop { background: rgba(0,0,0,.75); }
  dialog img { max-width: 96vw; max-height: 92vh; display: block; border-radius: 8px; }
  dialog p { color: #fff; margin: 8px 0 0; font-size: 13px; text-align: center; }
</style>
<header><div class="wrap">
  <div class="top"><h1>Postiz Theme Picker</h1><p>Ten open-design systems applied to the same Post0 screens and fixture data. Click any shot to enlarge.</p></div>
  <div class="row" id="modes"><span>View</span></div>
  <div class="row" id="picks"></div>
</div></header>
<main class="wrap" id="gallery"></main>
<dialog id="zoom"><img id="zoomImg" alt=""><p id="zoomCap"></p></dialog>
<script>
const data = ${JSON.stringify(data)};
let mode = 'theme', pick = { theme: 'current', screen: 'calendar' };
try { const saved = JSON.parse(localStorage.getItem('picker') || 'null'); if (saved) { mode = saved.mode; pick = saved.pick; } } catch {}
const el = (tag, props = {}, kids = []) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const shot = (src, label, note) => el('figure', {}, [
  el('figcaption', {}, [label, ...(note ? [el('code', { textContent: note })] : [])]),
  src ? el('img', { src, alt: label, loading: 'lazy', onclick: () => { zoomImg.src = src; zoomCap.textContent = label; zoom.showModal(); } })
      : el('div', { className: 'missing', textContent: 'Not captured' }),
]);
const render = () => {
  try { localStorage.setItem('picker', JSON.stringify({ mode, pick })); } catch {}
  modes.replaceChildren(el('span', { textContent: 'View' }), ...[['theme', 'One theme, every screen'], ['screen', 'One screen, every theme']].map(([id, label]) =>
    el('button', { id: 'mode-' + id, textContent: label, ariaPressed: String(mode === id), onclick: () => { mode = id; render(); } })));
  const options = mode === 'theme' ? data.columns.map((c) => [c.id, c.label]) : data.shots.map((s) => [s.name, s.title]);
  picks.replaceChildren(el('span', { textContent: mode === 'theme' ? 'Theme' : 'Screen' }), ...options.map(([id, label]) =>
    el('button', { id: 'pick-' + id, textContent: label, ariaPressed: String(pick[mode] === id), onclick: () => { pick[mode] = id; render(); } })));
  if (mode === 'theme') {
    const c = data.columns.find((x) => x.id === pick.theme);
    const group = (phone) => el('section', {}, [el('h2', { textContent: phone ? 'Phone' : 'Desktop' }),
      el('div', { className: 'grid' + (phone ? ' phones' : '') }, data.shots.filter((s) => s.phone === phone).map((s) => shot(data.images[c.id + '/' + s.name], s.title)))]);
    gallery.replaceChildren(el('h2', { textContent: c.label + ' · ' + c.note }), group(false), group(true));
  } else {
    const s = data.shots.find((x) => x.name === pick.screen);
    gallery.replaceChildren(el('div', { className: 'grid' + (s.phone ? ' phones' : '') },
      data.columns.map((c) => shot(data.images[c.id + '/' + s.name], c.label, c.note))));
  }
};
render();
</script>
`;
writeFileSync(`${out}index.html`, html);
console.log('wrote', `${out}index.html`, Object.keys(images).length, 'images');
