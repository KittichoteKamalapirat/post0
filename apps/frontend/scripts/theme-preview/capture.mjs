// Captures the pages in shots.mjs for review.
// Needs the frontend on :4200 and fixture-backend.mjs on :3000.
// Usage: node capture.mjs [outDir] [shotName...]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { shots } from './shots.mjs';
import { themeCss } from './themes.mjs';

const base = 'http://localhost:4200';
const [outArg, ...names] = process.argv.slice(2);
const outDir = resolve(outArg || new URL('./out', import.meta.url).pathname);

// THEME=<name> overlays a theme from themes.mjs on the running app.
const theme = process.env.THEME;
const hideDevChrome = 'nextjs-portal, [data-nextjs-toast] { display: none !important; }';

// A step is a visible text or aria-label to click, { role, name } to click by
// accessible role, or { type, into } to type into the first element matching
// `into` (the post editor by default).
const runStep = async (page, step) => {
  if (typeof step === 'string') {
    await page
      .getByText(step, { exact: true })
      .or(page.getByLabel(step, { exact: true }))
      .first()
      .click();
  } else if (step.role) {
    await page.getByRole(step.role, { name: step.name, exact: true }).click();
  } else {
    await page.locator(step.into || '.ProseMirror').first().click();
    await page.keyboard.type(step.type);
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
};

const capture = async (browser, shot) => {
  const context = await browser.newContext({
    viewport: shot.viewport,
    deviceScaleFactor: 2,
    timezoneId: 'UTC',
  });
  if (shot.auth) {
    await context.addCookies([{ name: 'auth', value: 'fixture', url: base }]);
  }
  if (theme) {
    await context.addInitScript((css) => {
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.append(style);
      });
    }, themeCss(theme).replace(':root {', ':root:root {').replace('\nbody {', '\nhtml body {'));
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log(shot.name, 'pageerror', error.message));
  await page.goto(base + shot.path, { waitUntil: 'networkidle', timeout: 90000 });
  await page.addStyleTag({ content: hideDevChrome });
  for (const step of shot.steps || []) {
    await runStep(page, step);
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const file = `${outDir}/${shot.name}.png`;
  await page.screenshot({ path: file });
  console.log('captured', file);
  await context.close();
};

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
// Two at a time: the dev server compiles on first request and times out under more.
const queue = shots.filter((shot) => !names.length || names.includes(shot.name));
const worker = async () => {
  for (let shot = queue.shift(); shot; shot = queue.shift()) {
    await capture(browser, shot);
  }
};
await Promise.all([worker(), worker()]);
await browser.close();
