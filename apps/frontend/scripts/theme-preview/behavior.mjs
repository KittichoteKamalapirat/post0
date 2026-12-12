// Drives the calendar and the composer against fixture-backend.mjs and asserts
// the flows behind the Post0 layout still work. Prints one "ok" per check.
// Needs the frontend on :4200 and fixture-backend.mjs on :3000.
// Usage: node behavior.mjs
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = 'http://localhost:4200';
const browser = await chromium.launch({ channel: 'chrome' });

const open = async (path = '/launches', setup) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: 'UTC',
  });
  await context.addCookies([{ name: 'auth', value: 'fixture', url: base }]);
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  await setup?.(page);
  await page.goto(base + path, { waitUntil: 'networkidle', timeout: 90000 });
  return page;
};

const ok = (message) => console.log('ok', message);
const button = (page, name) => page.getByRole('button', { name, exact: true });
const rangeLabel = (page) =>
  page.locator('.calendar-toolbar > div').first().locator('div').first();
const card = (page, text) => page.locator('.calendar-item', { hasText: text });
const action = (page, text, tooltip) =>
  card(page, text).locator(`svg[data-tooltip-content="${tooltip}"]`);
const composer = (page) => page.locator('.composer');

const closeComposer = async (page) => {
  await composer(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Yes, close it!' }).click();
  await composer(page).waitFor({ state: 'detached' });
};

{
  const page = await open();
  assert.equal(await button(page, 'Week').getAttribute('aria-pressed'), 'true');
  const week = await rangeLabel(page).textContent();

  await button(page, 'Day').click();
  await page.waitForLoadState('networkidle');
  assert.equal(await button(page, 'Day').getAttribute('aria-pressed'), 'true');
  assert.notEqual(await rangeLabel(page).textContent(), week);
  ok(`day view: ${await rangeLabel(page).textContent()}`);

  await button(page, 'Month').click();
  await page.waitForLoadState('networkidle');
  assert.match(await rangeLabel(page).textContent(), /^\w+ \d{4}$/);
  assert.equal(await page.locator('[aria-current="date"]').count(), 1, 'today is marked in month view');
  ok(`month view: ${await rangeLabel(page).textContent()}, today marked`);

  await button(page, 'Week').click();
  await page.waitForLoadState('networkidle');
  assert.equal(await rangeLabel(page).textContent(), week);
  await button(page, 'Next').click();
  assert.notEqual(await rangeLabel(page).textContent(), week);
  await button(page, 'Today').click();
  assert.equal(await rangeLabel(page).textContent(), week);
  ok('week view, next and Today return to this week');

  await button(page, 'List view').click();
  await page.waitForLoadState('networkidle');
  await card(page, 'Rye starter').waitFor();
  assert.equal(await page.locator('.calendar-item').count(), 8, 'list shows every post');
  assert.match(await rangeLabel(page).textContent(), /Page 1 of 1/);
  assert.equal(await card(page, 'Sourdough').getByText('Recipes').count(), 1, 'tag name shown in the list');
  await button(page, 'Scheduled').click();
  await page.waitForLoadState('networkidle');
  assert.equal(await button(page, 'Scheduled').getAttribute('aria-pressed'), 'true');
  ok('list view: 8 posts, state filter, tag name');

  await button(page, 'Calendar view').click();
  await page.waitForLoadState('networkidle');
  assert.equal(await button(page, 'Week').getAttribute('aria-pressed'), 'true');
  ok('calendar view returns to week');

  const status = card(page, 'Cinnamon').locator('[aria-label^="Publication status"]');
  const box = await status.boundingBox();
  const scroll = await status.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.equal(scroll, 0, 'status label is not clipped');
  assert.ok(box.width > 40, 'status label has its full width');
  assert.equal(
    await card(page, 'Cinnamon').locator('[data-tooltip-content="Recipes"]').count(),
    1,
    'tag name is in the tooltip of the tag dot'
  );
  ok(`status label "${(await status.textContent()).trim()}" fits; tag dot has its name`);

  await card(page, 'Rye starter').hover();
  await page.waitForTimeout(300);
  const actions = card(page, 'Rye starter').locator('.calendar-item-actions');
  assert.equal(await actions.evaluate((el) => getComputedStyle(el).opacity), '1');
  ok('hover shows the post actions');

  const popup = page.context().waitForEvent('page');
  await action(page, 'Rye starter', 'Preview Post').click();
  const preview = await popup;
  await preview.waitForURL(/\/p\/p7\?share=true$/);
  await preview.close();
  ok(`preview opens ${new URL(preview.url()).pathname}`);

  await card(page, 'Sourdough').hover();
  await action(page, 'Sourdough', 'Post Statistics').click();
  await page.locator('.modal-panel').getByText('Statistics', { exact: true }).waitFor();
  await page.locator('.modal-panel').getByRole('button', { name: 'Close' }).click();
  ok('statistics opens in a modal');

  await card(page, 'Rye starter').hover();
  await action(page, 'Rye starter', 'Delete Post').click();
  await page.getByText('Are you sure you want to delete this post?').waitFor();
  await page.getByRole('button', { name: 'No, cancel!' }).click();
  ok('delete asks for confirmation');

  const target = page
    .locator('.calendar-grid > *')
    .nth(8 + 3 * 8 + 1 + 6)
    .locator('.calendar-cell');
  const moved = page.waitForRequest(
    (request) => request.url().endsWith('/posts/p7/date') && request.method() === 'PUT'
  );
  await card(page, 'Rye starter').dragTo(target);
  const body = JSON.parse((await moved).postData());
  assert.equal(body.date, '2026-11-01T03:00:00');
  ok(`drag and drop moves the post to ${body.date}`);

  await card(page, 'Rye starter').hover();
  await action(page, 'Rye starter', 'Duplicate Post').click();
  await composer(page).waitFor();
  assert.match(await page.locator('.ProseMirror').first().textContent(), /Rye starter/);
  await closeComposer(page);
  ok('duplicate opens the composer with the post text');

  await card(page, 'What run').click();
  await composer(page).waitFor();
  assert.equal(await composer(page).getByRole('switch').count(), 1, 'editing lists only its channel');
  assert.equal(await composer(page).getByRole('switch').getAttribute('aria-checked'), 'true');
  assert.equal(await button(page, 'Global edit').count(), 0, 'no channel tabs while editing');
  await composer(page).getByRole('button', { name: 'Delete Post' }).waitFor();
  await closeComposer(page);
  ok('a post opens in edit mode with Delete Post');

  const collapse = button(page, 'Collapse channels');
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.getByRole('heading', { name: 'Channels' }).isVisible(), false);
  await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'), 'true');
  ok('channels panel collapses and expands');
  await page.context().close();
}

{
  const page = await open('/launches', (page) =>
    page.route('**/integrations/list', async (route) => {
      const json = await (await route.fetch()).json();
      json.integrations.forEach((integration, index) => {
        integration.customer =
          index % 2 ? { id: 'cu1', name: 'Bakery' } : { id: 'cu2', name: 'Cafe' };
      });
      await route.fulfill({ json });
    })
  );
  await page.locator('[data-tooltip-content="Select Customer"]').click();
  await page.getByText('Bakery', { exact: true }).last().click();
  await page.waitForTimeout(300);
  assert.match(page.url(), /customer=cu1/);
  ok('customer selector filters the calendar');
  await page.context().close();
}

{
  const page = await open();
  await page.getByText('Create Post', { exact: true }).first().click();
  await composer(page).waitFor();
  assert.equal(await button(page, 'Choose a channel').isDisabled(), true);

  await page.getByRole('switch', { name: 'Maya Lindqvist' }).click();
  await page.getByRole('switch', { name: 'Maya Bakes', exact: true }).click();
  assert.equal(await page.getByRole('switch', { name: 'Maya Lindqvist' }).getAttribute('aria-checked'), 'true');
  await button(page, 'Maya Bakes').waitFor();
  ok('channel switches select channels and add their tabs');

  await page.locator('.ProseMirror').first().click();
  await page.keyboard.type('Fresh sourdough out of the oven this morning.');
  await page.locator('.composer-preview').getByText('Fresh sourdough out of the oven this morning.').first().waitFor();
  ok('typing updates the preview');

  await composer(page).getByText(/\d{2}\/\d{2}\/\d{4}/).click();
  await page.getByText('Pick time').waitFor();
  await composer(page).getByRole('heading', { name: 'When' }).click();
  await page.getByText('Pick time').waitFor({ state: 'hidden' });
  ok('date picker opens and closes');

  await page.getByText('Repeat Post Every...').click();
  await page.getByText('Two Days', { exact: true }).click();
  await page.getByText('Repeat Post Every Two Days').waitFor();
  ok('repeat picks an interval');

  await page.getByText('Add New Tag').click();
  await page.locator('.menu-shadow').getByText('Recipes').click();
  await composer(page).getByRole('heading', { name: 'When' }).click();
  ok('tags picks a tag');

  await button(page, 'Add to Calendar').hover();
  await page.getByText('Post now', { exact: true }).waitFor();
  ok('hovering the primary action offers Post now');

  await button(page, 'Maya Bakes').click();
  await page.getByText('Edit content').waitFor();
  const settings = composer(page).getByRole('button', { name: /Maya Bakes Settings/ });
  await settings.click();
  assert.equal(await settings.getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('#social-content').isVisible(), false, 'settings replace the sections');
  await settings.click();
  assert.equal(await settings.getAttribute('aria-expanded'), 'false');
  await button(page, 'Global edit').click();
  ok('channel tab shows its settings drawer, which opens and closes');

  await page.getByText('Add comment / post').click();
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.ProseMirror').count(), 2);
  await page.locator('.ProseMirror').nth(1).click();
  await page.keyboard.type('Recipe in the comments.');
  ok('add comment / post adds a second editor');

  const saved = page.waitForRequest((r) => r.url().endsWith('/posts') && r.method() === 'POST');
  await button(page, 'Save as draft').click();
  const draft = JSON.parse((await saved).postData());
  assert.equal(draft.type, 'draft');
  assert.deepEqual(draft.posts.map((p) => p.integration.id).sort(), ['c1', 'c4']);
  assert.match(draft.posts[0].value[0].content, /Fresh sourdough/);
  assert.equal(draft.inter, 2);
  assert.deepEqual(draft.tags, [{ label: 'Recipes', value: 'Recipes' }]);
  await composer(page).waitFor({ state: 'detached' });
  ok(`save as draft posts ${draft.posts.length} channels with repeat and tag, and closes`);
  await page.context().close();
}

{
  const page = await open();
  await page.getByText('Create Post', { exact: true }).first().click();
  await page.getByRole('switch', { name: 'Maya Bakes', exact: true }).click();
  await page.locator('.ProseMirror').first().click();
  await page.keyboard.type('Rye starter check-in');
  const requests = [];
  page.on('request', (r) => r.url().endsWith('/posts') && r.method() === 'POST' && requests.push(r));
  await button(page, 'Add to Calendar').click();
  await page.waitForTimeout(800);
  const settings = composer(page).getByRole('button', { name: /Maya Bakes Settings/ });
  if (requests.length) {
    assert.equal(JSON.parse(requests[0].postData()).type, 'schedule');
    ok('add to calendar schedules the post');
  } else {
    assert.equal(await settings.getAttribute('aria-expanded'), 'true');
    ok('add to calendar stops on invalid channel settings and opens them');
    await closeComposer(page);
    ok('close asks before discarding and closes the composer');
  }
  await page.context().close();
}

await browser.close();
