import { expect, Page, test } from '@playwright/test';
import { leftPanel, openShared, rightPanel, showFiles } from './helpers';

const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Saved files' });
const recent = (page: Page) => sidebar(page).getByRole('region', { name: 'Recent documents' });
const recentItem = (page: Page, name: string) =>
  recent(page).locator('.recent-item').filter({ hasText: name });

/** Clicks one of a recent document's actions, which show when the pointer is over it. */
async function recentAction(page: Page, name: string, action: string): Promise<void> {
  await recentItem(page, name).hover();
  await recentItem(page, name).getByRole('button', { name: action }).click();
}

async function openFromDisk(page: Page, name: string, text: string): Promise<void> {
  await page
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await expect(page.getByText(`Opened "${name}"`)).toBeVisible();
}

test('lists documents from a share link under Recent, also after a reload', async ({ page }) => {
  await openShared(page, '{"order":42}', '[1,2]');
  await showFiles(page);
  await expect(recentItem(page, 'Shared link (left)')).toBeVisible();
  await expect(recentItem(page, 'Shared link (right)')).toBeVisible();
  // They are not saved files.
  await expect(sidebar(page)).toContainText('No saved files yet');

  await page.reload();
  await expect(recentItem(page, 'Shared link (left)')).toBeVisible();
});

test('lists a file opened from disk, opens it again and saves it', async ({ page }) => {
  await openShared(page, '{"left":1}', '{"right":2}');
  await showFiles(page);
  await openFromDisk(page, 'orders.json', '{"orders":[1,2,3]}');
  await expect(recentItem(page, 'orders.json')).toBeVisible();

  await recentAction(page, 'Shared link (left)', 'Open in right pane');
  await expect(rightPanel(page).locator('.panel-name')).toHaveText('Shared link (left)');

  await recentAction(page, 'orders.json', 'Save to the files');
  await expect(page.getByText('Saved as "orders.json"')).toBeVisible();
  await expect(
    sidebar(page).locator('.file-item').filter({ hasText: 'orders.json' }),
  ).toBeVisible();
  await expect(recentItem(page, 'orders.json')).toHaveCount(0);
  await expect(leftPanel(page).locator('.panel-name')).toHaveText('orders.json');
});

test('does not record a link made with the sensitive values hidden', async ({ page }) => {
  const payload = Buffer.from(
    JSON.stringify({ v: 1, l: '{"token":"***"}', r: '[]', m: 'edit', x: 1 }),
  ).toString('base64url');
  await page.goto(`/#s=r.${payload}`);
  await page.getByText('Opened the shared documents').waitFor();
  await showFiles(page);
  await expect(recent(page)).toContainText('are listed here');
  await expect(recent(page).locator('.recent-item')).toHaveCount(0);
});

test('clears the list, and stops remembering when turned off', async ({ page }) => {
  await openShared(page, '{"a":1}', '{"b":2}');
  await showFiles(page);
  await expect(recent(page).locator('.recent-item')).toHaveCount(2);

  await recent(page).getByRole('button', { name: 'Clear recent' }).click();
  await expect(recent(page).locator('.recent-item')).toHaveCount(0);

  await openFromDisk(page, 'one.json', '{"one":1}');
  await expect(recentItem(page, 'one.json')).toBeVisible();
  await recent(page).getByRole('button', { name: 'Turn off recent documents' }).click();
  await expect(recent(page)).toContainText('Recent documents are off');
  await expect(recent(page).locator('.recent-item')).toHaveCount(0);

  await openFromDisk(page, 'two.json', '{"two":2}');
  await page.reload();
  // With nothing to list, the sidebar starts closed.
  await showFiles(page);
  await expect(recent(page)).toContainText('Recent documents are off');

  await recent(page).getByRole('button', { name: 'Turn on recent documents' }).click();
  await openFromDisk(page, 'three.json', '{"three":3}');
  await expect(recentItem(page, 'three.json')).toBeVisible();
});
