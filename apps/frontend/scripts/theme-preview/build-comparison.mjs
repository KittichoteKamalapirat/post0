// Writes out/index.html: every captured page before (out/before) and after.
// Run capture.mjs first.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { shots } from './shots.mjs';

const columns = [
  { theme: 'before', dir: 'before/', label: 'Before', note: 'Original Postiz' },
  { theme: 'after', dir: '', label: 'After', note: 'Post0, matching the iOS app' },
];

const image = (file) =>
  `data:image/png;base64,${readFileSync(new URL(`./out/${file}`, import.meta.url)).toString('base64')}`;

const stepLabel = (step) =>
  typeof step === 'string' ? step : step.name || `type "${step.type}"`;

// Shots added after the original Postiz capture have no before image.
const figure = (shot, c) => {
  const file = `${c.dir}${shot.name}.png`;
  const body = existsSync(new URL(`./out/${file}`, import.meta.url))
    ? `<img loading="lazy" src="${image(file)}" alt="${shot.title}, ${c.label}">`
    : `<p class="missing">Not captured for ${c.note}.</p>`;
  return `<figure data-theme="${c.theme}">
        <figcaption>${c.label}</figcaption>
        ${body}
      </figure>`;
};

const section = (shot) => `
  <section class="${shot.viewport.width < 600 ? 'phone' : 'desktop'}">
    <h2>${shot.title}<span>${[shot.path, ...(shot.steps || []).map(stepLabel)].join(' · ')}</span></h2>
    <div class="row">
      ${columns.map((c) => figure(shot, c)).join('\n      ')}
    </div>
  </section>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Post0 Web Redesign</title>
<style>
  :root { --bg: #f6f5f2; --ink: #1f2427; --muted: #6b6f70; --line: #e2dfd8; --card: #fff; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif; }
  header { position: sticky; top: 0; z-index: 1; background: rgba(246,245,242,.92); backdrop-filter: blur(12px); border-bottom: 1px solid var(--line); padding: 16px 24px; display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; justify-content: space-between; }
  h1 { font-size: 18px; margin: 0; }
  header p { margin: 0; color: var(--muted); font-size: 13px; }
  .filters { display: flex; gap: 6px; flex-wrap: wrap; }
  .filters button { font: inherit; font-size: 13px; border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 999px; padding: 6px 14px; cursor: pointer; }
  .filters button[aria-pressed="true"] { background: var(--ink); color: #fff; border-color: var(--ink); }
  main { padding: 8px 24px 64px; max-width: 1800px; margin: 0 auto; }
  section { padding: 28px 0; border-bottom: 1px solid var(--line); }
  h2 { font-size: 16px; margin: 0 0 14px; display: flex; gap: 12px; align-items: baseline; flex-wrap: wrap; }
  h2 span { font-weight: 400; color: var(--muted); font-size: 13px; font-family: ui-monospace, Menlo, monospace; }
  .row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
  .phone .row { grid-template-columns: repeat(2, minmax(0, 340px)); justify-content: start; }
  figure { margin: 0; }
  figcaption { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
  .missing { margin: 0; padding: 48px 16px; text-align: center; color: var(--muted); border: 1px dashed var(--line); border-radius: 10px; }
  img { width: 100%; display: block; border-radius: 10px; border: 1px solid var(--line); background: var(--card); }
  body[data-only] .row { grid-template-columns: minmax(0, 1fr); }
  body[data-only] .phone .row { grid-template-columns: minmax(0, 390px); }
  body[data-only="before"] figure:not([data-theme="before"]),
  body[data-only="after"] figure:not([data-theme="after"]) { display: none; }
  @media (max-width: 760px) {
    header, main { padding-left: 16px; padding-right: 16px; }
    .row, .phone .row { grid-template-columns: minmax(0, 1fr); }
  }
</style>
</head>
<body>
<header>
  <div>
    <h1>Post0 web: before and after</h1>
    <p>${columns.map((c) => `<b>${c.label}</b> ${c.note}`).join(' · ')}.</p>
  </div>
  <div class="filters" role="group" aria-label="Show">
    <button aria-pressed="true" data-only="">Side by side</button>
    ${columns.map((c) => `<button aria-pressed="false" data-only="${c.theme}">${c.label}</button>`).join('\n    ')}
  </div>
</header>
<main>${shots.map(section).join('')}
</main>
<script>
  for (const button of document.querySelectorAll('.filters button')) {
    button.addEventListener('click', () => {
      const only = button.dataset.only;
      if (only) document.body.dataset.only = only; else delete document.body.dataset.only;
      for (const b of document.querySelectorAll('.filters button')) b.setAttribute('aria-pressed', String(b === button));
    });
  }
</script>
</body>
</html>
`;

const out = new URL('./out/index.html', import.meta.url);
writeFileSync(out, html);
console.log(out.pathname);
