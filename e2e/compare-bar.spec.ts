import { Page, expect, test } from '@playwright/test';
import { openCompareOptions, openShared } from './helpers';

const item = (sku: string, qty: number) => ({ sku, qty });
const before = { status: 'packed', note: null, items: [item('KB', 1), item('MS', 1)] };
const after = { status: 'shipped', items: [item('KB', 1), item('HD', 1)], tracking: 'T-1' };

const open = (page: Page) =>
  openShared(page, JSON.stringify(before), JSON.stringify(after), 'compare');

const bar = (page: Page) => page.locator('.compare-bar');

/** The bar is one row: nothing in it has wrapped or spilled past its edge. */
async function expectOneRow(page: Page): Promise<void> {
  const size = await bar(page).evaluate((el) => ({
    height: el.clientHeight,
    over: el.scrollWidth - el.clientWidth,
    right: Math.max(...[...el.children].map((c) => c.getBoundingClientRect().right)),
    edge: el.getBoundingClientRect().right,
  }));
  expect(size.height).toBeLessThan(48);
  expect(size.over).toBeLessThanOrEqual(0);
  expect(size.right).toBeLessThanOrEqual(size.edge);
}

for (const width of [1440, 1280, 1024, 900, 390]) {
  test(`keeps the compare bar on one row at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    await expect(bar(page).locator('.stat.chg')).toBeVisible();
    await expectOneRow(page);

    // Also while stepping, when the position is at its longest.
    await bar(page).getByRole('button', { name: 'Next difference' }).click();
    await expectOneRow(page);
    await bar(page).getByRole('button', { name: 'Text' }).click();
    await expect(bar(page).locator('.stat.add')).toBeVisible();
    await expectOneRow(page);
  });
}

test('steps through the differences, wrapping around', async ({ page }) => {
  await open(page);
  const stepper = page.getByRole('group', { name: 'Step through the differences' });
  const current = page.locator('.change-item.current');
  await expect(stepper).toContainText('5 differences');

  await stepper.getByRole('button', { name: 'Next difference' }).click();
  await expect(stepper).toContainText('Difference 1 of 5');
  await expect(current).toContainText('$.status');
  await expect(page.locator('.left-panel .node-row.selected')).toHaveAttribute(
    'data-path',
    '$.status',
  );

  await stepper.getByRole('button', { name: 'Previous difference' }).click();
  await expect(stepper).toContainText('Difference 5 of 5');
  await expect(current).toContainText('$.tracking');
  await expect(page.locator('.right-panel .node-row.selected')).toHaveAttribute(
    'data-path',
    '$.tracking',
  );
});

test('keeps the rarer settings under Options, and marks ignored paths', async ({ page }) => {
  await open(page);
  const button = bar(page).getByRole('button', { name: /^Options/ });
  await expect(page.getByLabel('Match array items by key')).toHaveCount(0);

  const options = await openCompareOptions(page);
  await expect(options).toBeFocused();
  await options.getByLabel('Paths to ignore (JSONPath, comma-separated)').fill('$.status');
  await page.keyboard.press('Escape');
  await expect(options).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(button).toHaveAccessibleName('Options (ignoring paths)');
  await expect(bar(page).locator('.active-dot')).toBeVisible();

  await openCompareOptions(page);
  await page.locator('.left-panel').click();
  await expect(options).toHaveCount(0);
});

test('steps through the changed lines in the text diff', async ({ page }) => {
  await openShared(
    page,
    '{\n"a": 1,\n"b": 2,\n"c": 3\n}',
    '{\n"a": 0,\n"b": 2,\n"c": 4\n}',
    'compare',
  );
  await bar(page).getByRole('button', { name: 'Text' }).click();
  const stepper = page.getByRole('group', { name: 'Step through the differences' });
  await expect(stepper).toContainText('2 differences');
  await stepper.getByRole('button', { name: 'Next difference' }).click();
  await expect(stepper).toContainText('Difference 1 of 2');
  await stepper.getByRole('button', { name: 'Next difference' }).click();
  await expect(stepper).toContainText('Difference 2 of 2');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const list = (page: Page) => page.locator('app-compare-merged');
  const rows = (page: Page, path: string) =>
    list(page).locator(`.node-row[data-path=${JSON.stringify(path)}]`);

  test('keeps the bar on one row with thousands of differences', async ({ page }) => {
    const document = (value: number) =>
      JSON.stringify(Object.fromEntries(Array.from({ length: 2000 }, (_, i) => ['k' + i, value])));
    await openShared(page, document(0), document(1), 'compare');
    await expect(bar(page).locator('.stat.chg')).toContainText('~2000');
    await expectOneRow(page);
    await bar(page).getByRole('button', { name: 'Previous difference' }).click();
    await expectOneRow(page);
  });

  test('shows both documents as one list', async ({ page }) => {
    await open(page);
    await expect(page.locator('.left-panel')).toHaveCount(0);
    expect((await list(page).boundingBox())!.y).toBeLessThan(150);

    // Unchanged once; a changed value as its old line, then its new one.
    await expect(rows(page, '$.items[0]')).toHaveCount(1);
    await expect(rows(page, '$.status')).toHaveCount(2);
    await expect(rows(page, '$.status').first()).toHaveClass(/mark-del/);
    await expect(rows(page, '$.status').first()).toContainText('packed');
    await expect(rows(page, '$.status').last()).toHaveClass(/mark-add/);
    await expect(rows(page, '$.status').last()).toContainText('shipped');
    await expect(rows(page, '$.note')).toHaveClass(/mark-del/);
    await expect(rows(page, '$.tracking')).toHaveClass(/mark-add/);

    const sides = page.getByRole('group', { name: 'Documents shown' });
    await sides.getByRole('button', { name: 'Before' }).click();
    await expect(rows(page, '$.tracking')).toHaveCount(0);
    await expect(rows(page, '$.status')).toContainText('packed');
    await sides.getByRole('button', { name: 'After' }).click();
    await expect(rows(page, '$.note')).toHaveCount(0);
    await expect(rows(page, '$.status')).toContainText('shipped');
  });

  test('opens and closes a node, steps, and hides unchanged values', async ({ page }) => {
    await open(page);
    await rows(page, '$.items').click();
    await expect(rows(page, '$.items[0]')).toHaveCount(0);

    // Stepping to a difference inside opens the way to it.
    const next = bar(page).getByRole('button', { name: 'Next difference' });
    for (let i = 0; i < 3; i++) await next.click();
    await expect(list(page).locator('app-json-tree-node.current .node-row')).toHaveAttribute(
      'data-path',
      '$.items[1]',
    );

    const options = await openCompareOptions(page);
    await options.getByLabel('Changes only').check();
    await expect(rows(page, '$.items[0]')).toHaveCount(0);
    await options.getByRole('button', { name: 'Swap sides' }).click();
    await expect(rows(page, '$.status').first()).toContainText('shipped');
  });
});
