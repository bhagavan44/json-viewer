import { Locator, expect, test } from '@playwright/test';
import { leftPanel, openShared, rightPanel } from './helpers';

const item = (sku: string, qty: number) => ({ sku, qty });
const items = (from: number, to: number) =>
  Array.from({ length: to - from }, (_, i) => item(`SKU-${from + i}`, 1));

const before = { note: 'old', list: [item('GONE', 1), ...items(0, 40)], total: 1 };
const after = { list: [...items(0, 40), item('NEW', 2)], total: 2 };

/** The top of the row for `path`, to see that two sides are level. */
const top = async (pane: Locator, path: string) =>
  (await pane.locator(`[data-path=${JSON.stringify(path)}]`).boundingBox())!.y;

/** Each line's height: virtual scrolling needs them all to be 26px. */
const heights = (pane: Locator) =>
  pane
    .locator('app-json-tree-node')
    .evaluateAll((rows) => [...new Set(rows.map((r) => r.getBoundingClientRect().height))]);

test.beforeEach(async ({ page }) => {
  await openShared(page, JSON.stringify(before), JSON.stringify(after), 'compare');
});

test('leaves gaps so that matching values are level', async ({ page }) => {
  const left = leftPanel(page);
  const right = rightPanel(page);

  await expect(left.locator('.blank-row').first()).toBeAttached();
  // The left list has one item before SKU-0, and `note` before the list.
  expect(await top(left, '$.list[1]')).toBeCloseTo(await top(right, '$.list[0]'), 0);
  expect(await top(left, '$.note')).toBeLessThan(await top(right, '$.list'));
  await expect(right.locator('.blank-row')).not.toHaveCount(0);
  expect(await heights(left)).toEqual([26]);
  expect(await heights(right)).toEqual([26]);
});

test('scrolls and collapses the two sides together', async ({ page }) => {
  const viewport = (pane: Locator) => pane.locator('.tree-viewport');
  const scrollTop = (pane: Locator) => viewport(pane).evaluate((el) => el.scrollTop);
  const left = leftPanel(page);
  const right = rightPanel(page);
  await expect(left.locator('.blank-row').first()).toBeAttached();

  await viewport(left).evaluate((el) => (el.scrollTop = 520));
  await expect.poll(() => scrollTop(right)).toBe(520);
  await viewport(right).evaluate((el) => (el.scrollTop = 104));
  await expect.poll(() => scrollTop(left)).toBe(104);

  await viewport(left).evaluate((el) => (el.scrollTop = 0));
  await right.locator('[data-path="$.list"]').click();
  await expect(left.locator('[data-path="$.list"]')).toHaveAttribute('aria-expanded', 'false');
  await expect(left.locator('[data-path="$.total"]')).toBeVisible();
  expect(await top(left, '$.total')).toBeCloseTo(await top(right, '$.total'), 0);
});

test('tints the closing bracket of a removed or added object', async ({ page }) => {
  const left = leftPanel(page);
  await expect(left.locator('.closing-row.mark-del')).toHaveCount(1);
  const right = rightPanel(page);
  await right.locator('.tree-viewport').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(right.locator('.closing-row.mark-add')).toHaveCount(1);
});

test('shows only the changes on both sides, still level', async ({ page }) => {
  await page.getByLabel('Changes only').check();
  const left = leftPanel(page);
  const right = rightPanel(page);
  await expect(left.locator('[data-path="$.list[2]"]')).toHaveCount(0);
  expect(await top(left, '$.total')).toBeCloseTo(await top(right, '$.total'), 0);
});

test('skips the gaps with the arrow keys', async ({ page }) => {
  const right = rightPanel(page);
  // Clicking a container also toggles it: twice leaves `$.list` open and selected.
  await right.locator('[data-path="$.list"]').click();
  await right.locator('[data-path="$.list"]').click();
  await right.locator('.tree-viewport').press('ArrowDown');
  // The removed item's gap sits between the two.
  await expect(right.locator('[data-path="$.list[0]"]')).toHaveAttribute('aria-selected', 'true');
});

test('stops aligning while a side is filtered to its matches', async ({ page }) => {
  const left = leftPanel(page);
  const right = rightPanel(page);
  await expect(right.locator('.blank-row').first()).toBeAttached();

  await left.getByLabel('Search keys and values, or run a JSONPath').fill('total');
  await left.getByRole('button', { name: 'Filter to matching nodes' }).click();
  await expect(left.locator('app-json-tree-node')).toHaveCount(3);
  await expect(right.locator('.blank-row')).toHaveCount(0);

  await left.getByRole('button', { name: 'Filter to matching nodes' }).click();
  await expect(right.locator('.blank-row').first()).toBeAttached();
});
