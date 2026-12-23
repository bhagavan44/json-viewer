import { expect, test } from '@playwright/test';
import {
  leftPanel,
  openCompareOptions,
  openShared,
  readClipboard,
  rightPanel,
  storedSession,
} from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const before = '{"a":1,"b":2,"c":3}';
const after = '{"a":1,"b":20,"d":4,"e":5}';

test('shows the counts and lists each difference', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  const bar = page.locator('.compare-bar');
  await expect(bar.locator('.stat.add')).toContainText('+2 added');
  await expect(bar.locator('.stat.del')).toContainText('1 removed');
  await expect(bar.locator('.stat.chg')).toContainText('~1 changed');

  const changes = page.locator('.change-item');
  await expect(changes).toHaveCount(4);
  await expect(changes.filter({ hasText: '$.b' })).toContainText('2 → 20');
  await expect(changes.filter({ hasText: '$.c' })).toContainText('3');
  await expect(leftPanel(page).locator('.node-row.mark-chg[data-path="$.b"]')).toBeVisible();
  await expect(rightPanel(page).locator('.node-row.mark-add[data-path="$.d"]')).toBeVisible();
});

test('says when the documents are identical', async ({ page }) => {
  await openShared(page, '{"a":1,"b":[1,2]}', '{"b":[1,2],"a":1}', 'compare');
  await expect(page.locator('.compare-bar .identical')).toBeVisible();
  await expect(page.locator('.changes-header')).toContainText('0 differences');
});

test('hides unchanged nodes with Changes only', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  const left = leftPanel(page);
  await expect(left.locator('.node-row[data-path="$.a"]')).toBeVisible();

  await page.locator('.compare-bar').getByLabel('Changes only').check();
  await expect(left.locator('.node-row[data-path="$.a"]')).toHaveCount(0);
  await expect(left.locator('.node-row[data-path="$.b"]')).toBeVisible();

  await page.locator('.compare-bar').getByLabel('Changes only').uncheck();
  await expect(left.locator('.node-row[data-path="$.a"]')).toBeVisible();
});

test('swaps the two sides', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  const bar = page.locator('.compare-bar');
  await expect(bar.locator('.stat.add')).toContainText('+2 added');

  await bar.getByRole('button', { name: 'Swap sides' }).click();
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(bar.locator('.stat.del')).toContainText('2 removed');
  await expect(page.locator('.change-item').filter({ hasText: '$.b' })).toContainText('20 → 2');
  await expect(leftPanel(page).locator('.node-row[data-path="$.e"]')).toBeVisible();
});

test('leaves ignored paths out of the comparison', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  const bar = page.locator('.compare-bar');
  const options = await openCompareOptions(page);
  const ignore = options.getByLabel('Paths to ignore (JSONPath, comma-separated)');

  await ignore.fill('$.b, $.e');
  await expect(bar.locator('.stat.chg')).toContainText('~0 changed');
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(page.locator('.changes-header')).toContainText('2 differences');

  await ignore.fill('$.[');
  await expect(bar.locator('.ignore-error')).toBeVisible();

  await ignore.fill('');
  await expect(bar.locator('.ignore-error')).toHaveCount(0);
  await expect(page.locator('.changes-header')).toContainText('4 differences');
});

test('matches array items by key, or by position when turned off', async ({ page }) => {
  const items = (ids: number[]) =>
    JSON.stringify({ items: ids.map((id) => ({ id, name: `Item ${id}` })) });
  await openShared(page, items([1, 2, 3]), items([0, 1, 2, 3]), 'compare');
  const bar = page.locator('.compare-bar');
  const options = await openCompareOptions(page);
  await expect(options.locator('.matched-by')).toContainText('Arrays matched by id');
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(bar.locator('.stat.chg')).toContainText('~0 changed');

  await options.getByLabel('Match array items by key').uncheck();
  await expect(options.locator('.matched-by')).toHaveCount(0);
  await expect(bar.locator('.stat.add')).toContainText('+1 added');
  await expect(bar.locator('.stat.chg')).toContainText('~6 changed');
});

test('copies a JSON Patch from the left document to the right one', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  const options = await openCompareOptions(page);
  await options.getByRole('button', { name: 'Copy as JSON Patch' }).click();
  await expect(page.getByText('Copied JSON Patch: 4 operations')).toBeVisible();

  const patch = JSON.parse(await readClipboard(page)) as { op: string; path: string }[];
  expect(patch).toEqual(
    expect.arrayContaining([
      { op: 'replace', path: '/b', value: 20 },
      { op: 'remove', path: '/c' },
      { op: 'add', path: '/d', value: 4 },
      { op: 'add', path: '/e', value: 5 },
    ]),
  );
  expect(patch).toHaveLength(4);
});

test('leaves ignored trailing array items out of the copied patch', async ({ page }) => {
  await openShared(page, '[1,2]', '[1]', 'compare');
  const options = await openCompareOptions(page);
  await options.getByLabel('Paths to ignore (JSONPath, comma-separated)').fill('$[1]');
  await expect(page.locator('.compare-bar .identical')).toBeVisible();
  await options.getByRole('button', { name: 'Copy as JSON Patch' }).click();
  await expect(page.getByText('Copied JSON Patch: 0 operations')).toBeVisible();
  expect(JSON.parse(await readClipboard(page))).toEqual([]);
});

test('compares null as a valid document and copies its root replacement', async ({ page }) => {
  await openShared(page, 'null', '{}', 'compare');
  await expect(leftPanel(page).locator('.status-badge.valid')).toHaveText(/Valid/);
  await expect(leftPanel(page).locator('.node-row[data-path="$"]')).toContainText('null');
  await expect(page.locator('.compare-bar .stat.chg')).toContainText('~1 changed');
  const options = await openCompareOptions(page);
  await options.getByRole('button', { name: 'Copy as JSON Patch' }).click();
  await expect(page.getByText('Copied JSON Patch: 1 operation')).toBeVisible();
  expect(JSON.parse(await readClipboard(page))).toEqual([{ op: 'replace', path: '', value: {} }]);
});

test('makes differences available in a narrow layout and reveals a selected change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openShared(page, before, after, 'compare');
  const show = page.getByRole('button', { name: 'Differences (4)' });
  const differences = page.getByRole('complementary', { name: 'Differences' });
  await expect(differences).toHaveCount(0);
  await show.click();
  await expect(show).toHaveAttribute('aria-expanded', 'true');
  await differences.getByRole('button', { name: /\$\.b/ }).click();
  await expect(differences).toHaveCount(0);
  await expect(show).toBeFocused();
  // The old and the new value are outlined in the merged list.
  const current = page.locator('app-compare-merged app-json-tree-node.current');
  await expect(current).toHaveCount(2);
  await expect(current.first()).toContainText('2');
  await expect(current.last()).toContainText('20');
});

test('renders only visible differences and can scroll to the final change', async ({ page }) => {
  const keys = Array.from({ length: 2000 }, (_, i) => 'key' + i);
  const document = (value: number) =>
    JSON.stringify(Object.fromEntries(keys.map((k) => [k, value])));
  await openShared(page, document(0), document(1), 'compare');
  await expect(page.locator('.changes-header')).toContainText('2000 differences');
  const items = page.locator('.difference-list .change-item');
  await expect(items.first()).toBeVisible();
  expect(await items.count()).toBeLessThan(100);
  await page.locator('.difference-list').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(items.filter({ hasText: '$.key1999' })).toBeVisible();
});

test('compares as text, marking inserted and removed lines', async ({ page }) => {
  await openShared(
    page,
    '{\n  "a": 1,\n  "b": 2\n}',
    '{\n  "a": 1,\n  "b": 3,\n  "c": 4\n}',
    'compare',
  );
  const bar = page.locator('.compare-bar');
  await bar.getByRole('button', { name: 'Text' }).click();

  const diff = page.locator('app-json-text-diff');
  await expect(diff.locator('.line-insert').first()).toBeVisible();
  await expect(diff.locator('.line-delete').first()).toBeVisible();
  await expect(bar.locator('.stat.add')).toContainText('+2 lines');
  await expect(bar.locator('.stat.del')).toContainText('1 line');
  await expect(leftPanel(page)).toHaveCount(0);

  await bar.getByRole('button', { name: 'Structural' }).click();
  await expect(diff).toHaveCount(0);
  await expect(leftPanel(page).locator('.node-row.mark-chg[data-path="$.b"]')).toBeVisible();
});

test('normalises key order and formatting away in the text diff', async ({ page }) => {
  await openShared(page, '{"b":1,"a":[1,2]}', '{\n  "a": [1, 2],\n  "b": 1\n}', 'compare');
  const bar = page.locator('.compare-bar');
  await bar.getByRole('button', { name: 'Text' }).click();
  await expect(bar.locator('.stat.add')).not.toContainText('+0 lines');
  await expect(bar.locator('.identical')).toHaveCount(0);

  await bar.getByLabel('Normalise').check();
  await expect(bar.locator('.identical')).toContainText('The two texts are identical.');
  await expect(page.locator('app-json-text-diff .line-insert')).toHaveCount(0);
});

test('remembers the text view after a reload', async ({ page }) => {
  await openShared(page, before, after, 'compare');
  await page.locator('.compare-bar').getByRole('button', { name: 'Text' }).click();
  await expect(page.locator('app-json-text-diff .line-insert').first()).toBeVisible();
  await expect
    .poll(async () => ((await storedSession(page)) as { compareMode?: string } | null)?.compareMode)
    .toBe('text');

  await page.reload();
  await expect(page.locator('app-json-text-diff .line-insert').first()).toBeVisible();
  await expect(page.locator('.compare-bar').getByRole('button', { name: 'Text' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('cuts a long value in the differences list with an ellipsis', async ({ page }) => {
  const long = 'x'.repeat(200);
  await openShared(page, `{"a":"${long}"}`, `{"a":"${long}y"}`, 'compare');
  const list = page.locator('.difference-list');
  const value = list.locator('.change-values');
  await expect(value).toHaveCSS('text-overflow', 'ellipsis');

  const listBox = (await list.boundingBox())!;
  const valueBox = (await value.boundingBox())!;
  expect(valueBox.x + valueBox.width).toBeLessThanOrEqual(listBox.x + listBox.width);
  // Narrower than its text, so the ellipsis is drawn.
  expect(await value.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});
