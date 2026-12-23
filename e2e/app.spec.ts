import { expect, test } from '@playwright/test';
import { leftPanel, openCompareOptions, openShared, rightPanel, storedSession } from './helpers';

test('loads the workspace and the Monaco editor', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.app-title')).toHaveText('JSON Viewer');
  // Monaco is served from /vs/; this fails if the assets or the SPA rewrite break.
  await expect(leftPanel(page).locator('.monaco-editor')).toBeVisible();
  await expect(rightPanel(page).locator('.monaco-editor')).toBeVisible();
  await expect(leftPanel(page).locator('.status-badge')).toContainText('Empty');
});

test('opens a share link and shows the document as a tree', async ({ page }) => {
  await openShared(page, '{"order":{"id":42,"items":[{"sku":"A1","qty":2}]}}', '[]');
  const left = leftPanel(page);
  await expect(left.locator('.status-badge')).toContainText('Valid');

  await left.getByRole('button', { name: 'Tree view' }).click();
  await expect(left.locator('.node-key', { hasText: 'order' })).toBeVisible();
});

test('keeps every digit of large numbers in the tree', async ({ page }) => {
  await openShared(page, '{"id":12345678901234567890,"price":0.10000000000000000001}', '{}');
  const left = leftPanel(page);
  await left.getByRole('button', { name: 'Tree view' }).click();
  await expect(left.locator('.node-value', { hasText: '12345678901234567890' })).toBeVisible();
  await expect(left.locator('.node-value', { hasText: '0.10000000000000000001' })).toBeVisible();
});

test('runs a JSONPath query in the tree search', async ({ page }) => {
  const doc = '{"items":[{"sku":"A1","qty":1},{"sku":"B2","qty":3},{"sku":"C3","qty":5}]}';
  await openShared(page, doc, '{}');
  const left = leftPanel(page);
  await left.getByRole('button', { name: 'Tree view' }).click();

  await left.locator('.tb-input').fill('$.items[?(@.qty > 1)].sku');
  await expect(left.locator('.tb-count')).toContainText('2');
});

test('repairs text that is not quite JSON', async ({ page }) => {
  await openShared(page, "{name: 'x', tags: ['a',],}", '{}');
  const left = leftPanel(page);
  await expect(left.locator('.status-badge')).toContainText('Invalid');

  await left.locator('.fix-btn').click();
  await expect(left.locator('.status-badge')).toContainText('Valid');
});

test('compares two documents', async ({ page }) => {
  await openShared(page, '{"a":1,"b":2,"c":3}', '{"a":1,"b":20,"d":4}', 'compare');
  const bar = page.locator('.compare-bar');
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(bar.locator('.stat.del')).toContainText('1 removed');
  await expect(bar.locator('.stat.chg')).toContainText('~1 changed');
  await expect(page.locator('.changes-header')).toContainText('3 differences');
});

test('compares large documents in a Web Worker', async ({ page }) => {
  const workers: string[] = [];
  page.on('worker', (w) => workers.push(w.url()));
  const items = (n: number, qty: (i: number) => number) =>
    JSON.stringify(
      Array.from({ length: n }, (_, i) => ({ id: i, name: `Item number ${i}`, qty: qty(i) })),
      null,
      2,
    );
  // About 300 kB each: well above the size at which Compare moves to the worker.
  const before = items(4000, () => 1);
  const after = items(4001, (i) => (i % 1000 === 0 ? 2 : 1));
  await openShared(page, before, after, 'compare');

  const bar = page.locator('.compare-bar');
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(bar.locator('.stat.chg')).toContainText('~4 changed');
  await expect(page.locator('.changes-header')).toContainText('5 differences');
  await expect(page.locator('.change-item').first()).toContainText('1 → 2');
  expect(workers.some((url) => /\/worker-[A-Z0-9]+\.js(\?|$)/.test(url))).toBe(true);
});

test('opens the command palette with Ctrl+K', async ({ page }) => {
  await page.goto('/');
  await expect(leftPanel(page).locator('.monaco-editor')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  const search = page.getByRole('combobox', { name: 'Search actions' });
  await expect(search).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(search).toBeHidden();
});

test('restores the session from IndexedDB after a reload', async ({ page }) => {
  await openShared(page, '{"draft":"kept after reload"}', '[1,2,3]');
  // Autosave runs 500 ms after a change; wait until the session is in IndexedDB.
  await expect
    .poll(async () => (await storedSession(page))?.left?.text)
    .toContain('kept after reload');
  expect(await page.evaluate(() => localStorage.getItem('json-viewer-session'))).toBeNull();

  await page.reload();
  const left = leftPanel(page);
  await expect(left.locator('.status-badge')).toContainText('Valid');
  await expect(rightPanel(page).locator('.status-badge')).toContainText('Valid');
});

test('loads every Monaco file the editor asks for while editing', async ({ page }) => {
  // angular.json copies only part of Monaco into /vs/. A 404 here means the ignore list
  // removed something the JSON editor needs (the SPA rewrite would hide it in production).
  const missing: string[] = [];
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/vs/') && !response.ok()) missing.push(url.pathname);
  });

  await page.goto('/');
  const editor = leftPanel(page).locator('.monaco-editor');
  await expect(editor).toBeVisible();
  await editor.click();
  await page.keyboard.type('{"a": [1, tru');
  await page.keyboard.press('Control+Space');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+F');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Shift+Alt+F');
  await expect(leftPanel(page).locator('.status-badge')).toContainText('Invalid');

  expect(missing).toEqual([]);
});

test('names the theme switch, and lines the header buttons up', async ({ page }) => {
  await page.goto('/');
  const header = page.locator('app-header');
  await expect(header.getByRole('button', { name: /Switch to (light|dark) theme/ })).toBeVisible();

  /** The space between a button's icon and label, and the label's vertical centre. */
  const measure = async (name: string) => {
    const button = header.getByRole('button', { name });
    const icon = (await button.locator('mat-icon').boundingBox())!;
    const label = (await button.locator('.btn-label').boundingBox())!;
    return { gap: label.x - (icon.x + icon.width), centre: label.y + label.height / 2 };
  };
  const share = await measure('Share');
  const files = await measure('Files');
  expect(files.gap).toBeCloseTo(share.gap, 0);
  expect(files.centre).toBeCloseTo(share.centre, 0);
});

test('uses the app font in buttons and inputs', async ({ page }) => {
  await openShared(page, '{"a":1}', '{"a":2}', 'compare');
  const options = await openCompareOptions(page);
  for (const control of [
    options.getByRole('button', { name: 'Copy as JSON Patch' }),
    page.getByRole('button', { name: 'Swap sides' }),
    leftPanel(page).locator('.tb-input'),
  ])
    await expect(control).toHaveCSS('font-family', /^Inter/);
});

test('names shared panes, counts one line and right-aligns numbers in the table', async ({
  page,
}) => {
  await openShared(page, '[{"sku":"A1","qty":2}]', '{}');
  const left = leftPanel(page);
  await expect(left.locator('.panel-name')).toHaveText('Shared link (left)');
  await expect(rightPanel(page).locator('.panel-name')).toHaveText('Shared link (right)');
  await expect(left.locator('.footer-right')).toContainText('1 line');
  await expect(left.locator('.footer-right')).not.toContainText('1 lines');

  await left.getByRole('button', { name: 'Table view' }).click();
  await expect(left.getByRole('cell', { name: '2', exact: true })).toHaveCSS('text-align', 'right');
  await expect(left.getByRole('cell', { name: 'A1' })).toHaveCSS('text-align', 'left');
});
