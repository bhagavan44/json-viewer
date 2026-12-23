import { Page, expect, test } from '@playwright/test';
import { contrast, leftPanel, openShared, rightPanel } from './helpers';

const before = '{"order":"A-1","paid":true,"note":null,"qty":1,"items":{"a":1},"gone":"x"}';
const after = '{"order":"A-2","paid":false,"note":null,"qty":2,"items":{"a":1},"added":{"b":2}}';

/** Each selector's first match must reach the WCAG AA ratio for text. */
async function expectReadable(page: Page, selectors: string[]): Promise<void> {
  for (const selector of selectors) {
    const target = page.locator(selector).first();
    // Polled: Material and the theme fade colours in.
    await expect.poll(() => contrast(target), { message: selector }).toBeGreaterThanOrEqual(4.5);
  }
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test('keeps the accent and secondary text readable', async ({ page }) => {
      await openShared(page, before, after);
      await leftPanel(page).getByRole('button', { name: 'Tree view' }).click();
      // Twice: selected, and collapsed again so that it shows its item count.
      await leftPanel(page).locator('.node-row[data-path="$.items"]').dblclick();
      await expectReadable(page, [
        '.side-tag',
        '.recent-toggle',
        '.recent-toggle .files-count',
        '.files-empty small',
        '.left-panel .node-row.selected .item-count',
        '.left-panel .node-row.selected .node-colon',
        '.left-panel .insp-path',
        '.left-panel .node-value.type-null',
      ]);
    });

    test('keeps text readable on tinted comparison rows', async ({ page }) => {
      await openShared(page, before, after, 'compare');
      // Collapses the added object, so that it shows its item count on the tint.
      await rightPanel(page).locator('.node-row[data-path="$.added"]').click();
      await expectReadable(page, [
        '.compare-bar .mode-seg button.on',
        '.compare-bar .stat.add',
        '.compare-bar .stat.del',
        '.compare-bar .stat.chg',
        '.compare-bar .check',
        '.node-row.mark-chg .node-key',
        '.node-row.mark-chg .node-colon',
        '.node-row.mark-chg .type-string',
        '.node-row.mark-chg .type-number',
        '.node-row.mark-chg .type-boolean',
        '.node-row.mark-chg .diff-gutter',
        '.node-row.mark-add .item-count',
        '.node-row.mark-add .diff-gutter',
        '.node-row.mark-del .type-string',
        '.node-row.mark-del .diff-gutter',
      ]);
    });
  });
}
